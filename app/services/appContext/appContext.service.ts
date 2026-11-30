import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { addLangCacheEntry, deleteLangCacheConversation, LangCacheEntrySchema, searchLangCache, type LangCacheEntry } from "@/setups/cache/redisIrisLangCache.setup";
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

export type RagDocument = { docId: string; kind: "conversation" | "transcript"; markdown: string; title: string; category: string; language: string; version: number; sourceNode: string; outputId: string; externalUrls: string[]; chunks: string[] };
type Raw = Record<string, unknown>;
const record = (value: unknown): Raw => value && typeof value === "object" && !Array.isArray(value) ? value as Raw : {};
const safeJson = (value: unknown) => JSON.stringify(value, (_key, child: unknown) => child instanceof Date ? child.toISOString() : child, 2);
function structuredToMarkdown(value: unknown, depth = 0): string {
  if (value === null || value === undefined || value === "") return "Not specified";
  if (Array.isArray(value)) return value.length ? value.map((item) => `${"  ".repeat(depth)}- ${structuredToMarkdown(item, depth + 1).replace(/\n/gu, `\n${"  ".repeat(depth + 1)}`)}`).join("\n") : "None";
  if (typeof value === "object") return Object.entries(record(value)).map(([key, item]) => `${"  ".repeat(depth)}- **${key}:** ${structuredToMarkdown(item, depth + 1).replace(/\n/gu, `\n${"  ".repeat(depth + 1)}`)}`).join("\n");
  return String(value);
}

function splitMarkdown(markdown: string, maxChars = 4_000, overlapChars = 250): string[] {
  const sections = markdown.split(/(?=^#{1,6} )/mu).filter((section) => section.trim());
  const chunks: string[] = [];
  let current = "";
  for (const section of sections.length ? sections : [markdown]) {
    const rawBlocks = section.length <= maxChars ? [section] : section.match(new RegExp(`[\\s\\S]{1,${maxChars}}`, "gu")) ?? [section];
    const sectionHeading = section.match(/^#{1,6} .+$/mu)?.[0];
    const blocks = rawBlocks.map((block, index) => index > 0 && sectionHeading ? `${sectionHeading} (continued)\n\n${block}` : block);
    for (const block of blocks) {
      if (current && current.length + block.length > maxChars) {
        chunks.push(current.trim());
        current = `${current.slice(-overlapChars)}\n\n${block}`;
      } else current += `${current ? "\n\n" : ""}${block}`;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.length ? chunks : [markdown.slice(0, maxChars)];
}

export async function buildRagDocument(userId: string, conversationId: string): Promise<RagDocument[]> {
  const db = await getMongoDb();
  if (!ObjectId.isValid(conversationId)) return [];
  const conversation = await db.collection("conversations").findOne({ userId, _id: new ObjectId(conversationId) });
  if (!conversation) return [];
  const conversationRow = record(conversation);
  const latestRunId = typeof conversationRow.latestRunId === "string" ? conversationRow.latestRunId : undefined;
  const outputs = await db.collection("outputs").find({ userId, conversationId, ...(latestRunId ? { runId: latestRunId } : {}) }).sort({ createdAt: 1, nodeId: 1 }).toArray();
  const [tasks, lists, reminders] = await Promise.all([
    db.collection("tasks").find({ userId, conversationId }).sort({ createdAt: 1 }).toArray(),
    db.collection("listItems").find({ userId, conversationId }).sort({ type: 1, text: 1 }).toArray(),
    db.collection("reminders").find({ userId, conversationId }).sort({ createdAt: 1 }).toArray(),
  ]);
  const transcript = record(conversationRow.transcript);
  const titleOutput = [...outputs].reverse().find((item) => /MdMergerContextGenAgent|summarySynthesizerAgent/u.test(String(record(item).nodeId ?? ""))) ?? outputs[outputs.length - 1];
  const title = String(conversationRow.title ?? record(titleOutput).title ?? "Conversation");
  const category = String(conversationRow.category ?? "unknown");
  const language = String(transcript.language ?? conversationRow.language ?? conversationRow.outputLanguage ?? "unknown");
  const date = new Date(String(conversationRow.recordedAt ?? conversationRow.createdAt ?? Date.now())).toISOString();
  const metadata = `**Title:** ${title}\n**Category:** ${category}\n**Sub-category:** ${String(conversationRow.subCategory ?? "Not specified")}\n**Date:** ${date}\n**Language:** ${language}\n**Conversation ID:** ${conversationId}`;
  const outputSections = outputs.map((item) => {
    const output = record(item);
    const nodeId = String(output.nodeId ?? "agent");
    return `## ${String(output.title ?? nodeId)}\n\n**Source node:** ${nodeId}\n\n${String(output.markdown ?? "")}\n\n### Structured data\n\n${structuredToMarkdown(output.structured)}\n\n### Flags and sources\n\n${structuredToMarkdown({ flags: output.flags ?? [], sources: output.sources ?? [] })}`;
  });
  const primaryOutput = [...outputs].reverse().find((item) => /MdMergerContextGenAgent|summarySynthesizerAgent/u.test(String(record(item).nodeId ?? ""))) ?? outputs[outputs.length - 1];
  const primaryOutputRow = record(primaryOutput);
  const sourceNode = String(primaryOutputRow.nodeId ?? "conversation");
  const outputId = primaryOutputRow._id ? String(primaryOutputRow._id) : "conversation";
  const externalUrls = [...new Set(outputs.flatMap((item) => {
    const text = safeJson({ sources: record(item).sources, structured: record(item).structured });
    return text.match(/https?:\/\/[^\s"<>]+/giu)?.map((url) => url.replace(/[),.;]+$/u, "")) ?? [];
  }).filter((url) => /^https?:\/\//iu.test(url)))];
  const liveState = [
    `## Current task state\n\n${tasks.length ? tasks.map((task) => { const row = record(task); return `- [${row.done ?? row.completed ? "x" : " "}] ${String(row.task ?? "")} | Owner: ${String(row.owner ?? "Unassigned")} | Due: ${String(row.due ?? "Not set")}`; }).join("\n") : "No tasks."}`,
    `## Current buy and sell list state\n\n${lists.length ? lists.map((item) => { const row = record(item); return `- [${row.checked ? "x" : " "}] ${String(row.type ?? "item")}: ${String(row.text ?? "")}${row.quantity ? ` (${String(row.quantity)})` : ""}`; }).join("\n") : "No list items."}`,
    `## Reminders and dates\n\n${reminders.length ? reminders.map((item) => `- ${safeJson(item)}`).join("\n") : "No reminders."}`,
  ].join("\n\n");
  const personalized = typeof conversationRow.personalizedSummary === "string" ? `## Personalized summary\n\n${conversationRow.personalizedSummary}` : "";
  const fullMarkdown = `# ${title}\n\n${metadata}\n\n${[...outputSections, liveState, personalized].filter(Boolean).join("\n\n")}`;
  const version = Math.max(1, Number(conversationRow.ragVersion ?? 0) + 1);
  const common = { title, category, language, version, sourceNode, outputId, externalUrls };
  return [
    { ...common, docId: `${conversationId}:conversation:v${version}`, kind: "conversation" as const, markdown: fullMarkdown },
    { ...common, docId: `${conversationId}:transcript:v${version}`, kind: "transcript" as const, title: `${title} transcript`, externalUrls: [], markdown: `# ${title} — transcript\n\n${metadata}\n\n## Verbatim transcript\n\n${String(transcript.text ?? "")}` },
  ].map((document) => ({ ...document, chunks: splitMarkdown(document.markdown).map((chunk, index) => {
    const sectionPath = chunk.match(/^#{1,6} .+$/gmu)?.map((heading) => heading.replace(/^#+\s*/u, "")).join(" / ") || `Overview ${index + 1}`;
    return `${document.title} — ${document.kind} — ${sectionPath}\n\n${chunk}`;
  }) }));
}

export async function reindexConversation(userId: string, conversationId: string): Promise<void> {
  const documents = await buildRagDocument(userId, conversationId);
  if (!documents.length) return;
  const db = await getMongoDb();
  await db.collection("appContext").deleteMany({ userId, conversationId, kind: { $in: ["conversation", "transcript"] } });
  try { await deleteLangCacheConversation(userId, conversationId); } catch (error) { logger.warn("LangCache replacement delete failed", { conversationId, message: error instanceof Error ? error.message : String(error) }); }
  const rows: LangCacheEntry[] = documents.flatMap((document) => document.chunks.map((markdown, chunkIndex) => LangCacheEntrySchema.parse({
    id: randomUUID(), userId, conversationId, category: document.category, sourceNode: document.sourceNode, kind: document.kind,
    title: document.title, markdown, contextSummary: `${document.title}: ${markdown.slice(0, 400)}`, language: document.language, outputId: document.outputId,
    createdAt: new Date().toISOString(), docId: document.docId, version: document.version, section: markdown.split("\n")[0].split(" — ").slice(2).join(" — "), chunkIndex, totalChunks: document.chunks.length, externalUrls: document.externalUrls,
  })));
  for (const { chunks: _chunks, ...document } of documents) {
    await db.collection("ragDocuments").updateOne({ userId, conversationId, kind: document.kind, version: document.version }, { $set: { ...document, updatedAt: new Date() } }, { upsert: true });
  }
  await db.collection("appContext").deleteMany({ userId, conversationId, kind: { $in: ["conversation", "transcript", "generated_output", "summary_synthesis"] } });
  if (rows.length) await db.collection("appContext").insertMany(rows.map((row) => ({ ...row, createdAt: new Date(row.createdAt) })));
  for (const row of rows) {
    try { await addLangCacheEntry(row); } catch (error) { logger.warn("App-context chunk write failed", { conversationId, message: error instanceof Error ? error.message : String(error) }); }
  }
  await db.collection("conversations").updateOne({ userId, _id: new ObjectId(conversationId) }, { $set: { ragVersion: documents[0].version, ragUpdatedAt: new Date() } });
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
