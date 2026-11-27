import { randomUUID } from "node:crypto";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { addLangCacheEntry, LangCacheEntrySchema, searchLangCache, type LangCacheEntry } from "@/setups/cache/redisIrisLangCache.setup";

export type AppContextSearchResult = LangCacheEntry & { score: number };

export async function addToAppContext(entry: Omit<LangCacheEntry, "id">): Promise<string> {
  const id = randomUUID();
  const complete: LangCacheEntry = { ...entry, id };
  const db = await getMongoDb();
  await db.collection("appContext").insertOne({ ...complete, createdAt: new Date(complete.createdAt) });
  await addLangCacheEntry(complete);
  return id;
}

export async function searchAppContext(userId: string, query: string, topK: number, category?: string): Promise<AppContextSearchResult[]> {
  const hits = await searchLangCache(userId, query, topK, category);
  if (hits.length === 0) return [];
  const db = await getMongoDb();
  const ids = hits.map((hit) => hit.id);
  const rows = await db.collection("appContext").find({ id: { $in: ids }, userId }).toArray();
  const byId = new Map(rows.map((row) => [String(row.id), row]));
  return hits.flatMap((hit): AppContextSearchResult[] => {
    const row = byId.get(hit.id);
    if (!row || row.userId !== userId) return [];
    const createdAt = row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt);
    const hydrated = LangCacheEntrySchema.parse({ ...row, createdAt });
    return [{ ...hydrated, score: hit.score }];
  });
}
