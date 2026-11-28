import { z } from "zod";
import { getEnv } from "@/app/config/env.config";

export const LangCacheEntrySchema = z.object({
    id: z.string(),
    userId: z.string(),
    conversationId: z.string(),
    category: z.string(),
    sourceNode: z.string(),
    kind: z.string(),
    title: z.string(),
    markdown: z.string(),
    contextSummary: z.string(),
    language: z.string(),
    createdAt: z.string(),
});
export type LangCacheEntry = z.infer<typeof LangCacheEntrySchema>;
export type LangCacheHit = { id: string; score: number };

function endpoint(): { url: string; token: string } {
    const env = getEnv();
    if (
        !env.REDIS_IRIS_LANGCACHE_URL ||
        !env.REDIS_IRIS_LANGCACHE_TOKEN ||
        !env.REDIS_IRIS_LANGCACHE_CACHE_ID
    )
        throw new Error("Redis Iris LangCache credentials are not configured");
    return {
        url: `${env.REDIS_IRIS_LANGCACHE_URL.replace(/\/$/, "")}/v1/caches/${encodeURIComponent(env.REDIS_IRIS_LANGCACHE_CACHE_ID)}`,
        token: env.REDIS_IRIS_LANGCACHE_TOKEN,
    };
}

export async function addLangCacheEntry(entry: LangCacheEntry): Promise<void> {
    const config = endpoint();
    const response = await fetch(`${config.url}/entries`, {
        method: "POST",
        headers: {
            authorization: `Bearer ${config.token}`,
            "content-type": "application/json",
        },
        body: JSON.stringify({
            prompt: entry.contextSummary.slice(0, 1024) || entry.title,
            response: entry.markdown,
            attributes: {
                userId: entry.userId,
                category: entry.category,
                contextId: entry.id,
                conversationId: entry.conversationId,
                sourceNode: entry.sourceNode,
            },
        }),
    });
    if (!response.ok)
        throw new Error(
            `Redis Iris LangCache add failed (${response.status}); verify vendor API contract`,
        );
}

export async function searchLangCache(
    userId: string,
    query: string,
    topK: number,
    category?: string,
): Promise<LangCacheHit[]> {
    const config = endpoint();
    const response = await fetch(`${config.url}/entries/search`, {
        method: "POST",
        headers: {
            authorization: `Bearer ${config.token}`,
            "content-type": "application/json",
        },
        body: JSON.stringify({
            prompt: query.slice(0, 1024),
            attributes: { userId, ...(category ? { category } : {}) },
            searchStrategies: ["semantic"],
        }),
    });
    if (!response.ok)
        throw new Error(
            `Redis Iris LangCache search failed (${response.status}); verify vendor API contract`,
        );
    const resultSchema = z.object({
        attributes: z.record(z.string(), z.unknown()),
        score: z.number().optional(),
        similarity: z.number().optional(),
    });
    const responseSchema = z.union([
        z.object({ results: z.array(resultSchema) }),
        z.object({ entries: z.array(resultSchema) }),
        // Redis Cloud's current LangCache data plane returns `data`.
        z.object({ data: z.array(resultSchema) }),
    ]);
    const parsed = responseSchema.parse(await response.json());
    const results = "results" in parsed
        ? parsed.results
        : "entries" in parsed
            ? parsed.entries
            : parsed.data;
    return results
        .flatMap((result) => {
            const contextId = result.attributes.contextId;
            const ownerId = result.attributes.userId;
            if (typeof contextId !== "string" || ownerId !== userId) return [];
            if (category && result.attributes.category !== category) return [];
            return [{ id: contextId, score: result.score ?? result.similarity ?? 0 }];
        })
        .slice(0, topK);
}
