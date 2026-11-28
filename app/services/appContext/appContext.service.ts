import { randomUUID } from "node:crypto";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { addLangCacheEntry, LangCacheEntrySchema, searchLangCache, type LangCacheEntry } from "@/setups/cache/redisIrisLangCache.setup";
import { logger } from "@/types/lib/logger";

export type AppContextSearchResult = LangCacheEntry & { score: number };

export async function addToAppContext(entry: Omit<LangCacheEntry, "id">): Promise<string> {
  const id = randomUUID();
  const complete: LangCacheEntry = { ...entry, id };
  const db = await getMongoDb();
  await db.collection("appContext").insertOne({ ...complete, createdAt: new Date(complete.createdAt) });
  try {
    await addLangCacheEntry(complete);
  } catch (error) {
    // MongoDB is the source of truth. A cache outage or vendor contract error
    // must not discard a completed conversation workflow.
    logger.warn("App-context cache write failed; record remains in MongoDB", {
      conversationId: complete.conversationId,
      message: error instanceof Error ? error.message : String(error),
    });
  }
  return id;
}

export async function searchAppContext(userId: string, query: string, topK: number, category?: string): Promise<AppContextSearchResult[]> {
  const db = await getMongoDb();
  let hits: Awaited<ReturnType<typeof searchLangCache>>;
  try {
    hits = await searchLangCache(userId, query, topK, category);
  } catch (error) {
    logger.warn("App-context cache search failed; using MongoDB fallback", {
      message: error instanceof Error ? error.message : String(error),
    });
    return searchMongoAppContext(db, userId, query, topK, category);
  }
  if (hits.length === 0) return searchMongoAppContext(db, userId, query, topK, category);
  const ids = hits.map((hit) => hit.id);
  const rows = await db.collection("appContext").find({ id: { $in: ids }, userId }).toArray();
  const byId = new Map(rows.map((row) => [String(row.id), row]));
  const results = hits.flatMap((hit): AppContextSearchResult[] => {
    const row = byId.get(hit.id);
    if (!row || row.userId !== userId) return [];
    const createdAt = row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt);
    const hydrated = LangCacheEntrySchema.parse({ ...row, createdAt });
    return [{ ...hydrated, score: hit.score }];
  });
  return results.length > 0 ? results : searchMongoAppContext(db, userId, query, topK, category);
}

async function searchMongoAppContext(
  db: Awaited<ReturnType<typeof getMongoDb>>,
  userId: string,
  query: string,
  topK: number,
  category?: string,
): Promise<AppContextSearchResult[]> {
  const terms = query.toLocaleLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [];
  const rows = await db.collection("appContext")
    .find({ userId, ...(category ? { category } : {}) })
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray();
  return rows.map((row) => {
    const createdAt = row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt);
    const entry = LangCacheEntrySchema.parse({ ...row, createdAt });
    const haystack = `${entry.title}\n${entry.contextSummary}\n${entry.markdown}`.toLocaleLowerCase();
    const score = terms.reduce((total, term) => total + (haystack.includes(term) ? 1 : 0), 0);
    return { ...entry, score };
  }).filter((entry) => terms.length === 0 || entry.score > 0).sort((left, right) => right.score - left.score).slice(0, topK);
}
