import { z } from "zod";
import { getEnv } from "@/app/config/env.config";
import { withExponentialBackoff } from "@/types/lib/retry";
import { assertConfigured } from "@/app/config/features.config";

const HttpUrlSchema = z.string().url().refine((value) => ["http:", "https:"].includes(new URL(value).protocol));
const TavilyResultSchema = z.object({
    title: z.string(),
    url: HttpUrlSchema,
    content: z.string().optional().default(""),
    score: z.number().optional(),
    published_date: z.string().optional().nullable(),
    raw_content: z.string().optional().nullable(),
});
const TavilySearchResponseSchema = z.object({ results: z.array(TavilyResultSchema) });
const TavilyExtractResponseSchema = z.object({
    results: z.array(z.object({ url: HttpUrlSchema, raw_content: z.string().optional().default(""), content: z.string().optional().default(""), published_date: z.string().optional().nullable() })),
    failed_results: z.array(z.object({ url: z.string().optional(), error: z.string().optional() })).optional().default([]),
});
export type TavilyResult = z.infer<typeof TavilyResultSchema>;
export type TavilyExtractResult = z.infer<typeof TavilyExtractResponseSchema>["results"][number];
export type TavilySearchOptions = {
    searchDepth?: "basic" | "advanced" | "fast" | "ultra-fast";
    maxResults?: number;
    includeDomains?: string[];
    excludeDomains?: string[];
    timeRange?: "day" | "week" | "month" | "year";
    timeoutMs?: number;
};

async function tavilyRequest<T>(endpoint: "search" | "extract", body: Record<string, unknown>, schema: z.ZodType<T>, timeoutMs = 20_000): Promise<T> {
    assertConfigured("tavily");
    const apiKey = getEnv().TAVILY_API_KEY;
    return withExponentialBackoff(async () => {
        const response = await fetch(`https://api.tavily.com/${endpoint}`, {
            method: "POST",
            headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) throw new Error(`Tavily ${endpoint} request failed (${response.status})`);
        return schema.parse(await response.json());
    }, { attempts: 3, baseDelayMs: 250 });
}

export async function searchTavily(query: string, includeDomains: string[] = [], options: TavilySearchOptions = {}): Promise<TavilyResult[]> {
    const maxResults = Math.max(1, Math.min(20, Math.trunc(options.maxResults ?? 10)));
    return (await tavilyRequest("search", {
        query,
        search_depth: options.searchDepth ?? "basic",
        max_results: maxResults,
        include_domains: includeDomains.length ? includeDomains : (options.includeDomains ?? []),
        exclude_domains: options.excludeDomains ?? [],
        ...(options.timeRange ? { time_range: options.timeRange } : {}),
        include_raw_content: false,
        include_answer: false,
    }, TavilySearchResponseSchema, options.timeoutMs)).results;
}

export async function extractTavily(urls: string[], query: string, options: { extractDepth?: "basic" | "advanced"; timeoutMs?: number } = {}): Promise<TavilyExtractResult[]> {
    const uniqueUrls = [...new Set(urls)].filter((url) => { try { return ["http:", "https:"].includes(new URL(url).protocol); } catch { return false; } }).slice(0, 20);
    if (!uniqueUrls.length) return [];
    const response = await tavilyRequest("extract", {
        urls: uniqueUrls,
        query,
        chunks_per_source: 3,
        extract_depth: options.extractDepth ?? "advanced",
        format: "markdown",
        include_images: false,
        include_favicon: false,
    }, TavilyExtractResponseSchema, options.timeoutMs);
    return response.results;
}
