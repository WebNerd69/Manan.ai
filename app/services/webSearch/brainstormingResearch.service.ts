import { getWriter } from "@langchain/langgraph";
import { getEnv } from "@/config/env.config";
import { extractTavily, searchTavily, type TavilyExtractResult, type TavilyResult, type TavilySearchOptions } from "@/setups/webSearch/tavily.setup";

export type IdeaProfile = {
    coreIdea: string;
    targetUsers: string[];
    domain: string;
    category: string;
    keyFeatures: string[];
    constraints: string[];
    searchKeywords: string[];
};
export type ResearchQueryTrace = { q: string; resultCount: number; ms: number };
export type ResearchTrace = { queries: ResearchQueryTrace[]; urlsExtracted: string[]; urlsVerified: string[]; droppedClaims: number };
export type ResearchProgress = { node: string; activity: string; current?: number; total?: number };
export type EvidenceClaim = { text: string; sourceUrls: string[] };

const runs = new Map<string, {
    calls: number;
    searchCache: Map<string, Promise<TavilyResult[]>>;
    extractCache: Map<string, Promise<TavilyExtractResult[]>>;
    active: number;
    waiters: Array<() => void>;
}>();
const defaultProfile = (profile: IdeaProfile) => [profile.category, profile.coreIdea, ...profile.searchKeywords, ...profile.keyFeatures].filter(Boolean).join(" ").replace(/\s+/gu, " ").trim();
const normalizeQuery = (query: string) => query.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const domainFor = (url: string) => { try { return new URL(url).hostname.replace(/^www\./u, "").toLocaleLowerCase(); } catch { return ""; } };
function runState(runId: string) {
    let state = runs.get(runId);
    if (!state) {
        state = { calls: 0, searchCache: new Map(), extractCache: new Map(), active: 0, waiters: [] };
        runs.set(runId, state);
        if (runs.size > 100) runs.delete(runs.keys().next().value ?? runId);
    }
    return state;
}
async function withConcurrency<T>(state: ReturnType<typeof runState>, limit: number, task: () => Promise<T>): Promise<T> {
    if (state.active >= limit) await new Promise<void>((resolve) => state.waiters.push(resolve));
    state.active += 1;
    try { return await task(); }
    finally { state.active -= 1; state.waiters.shift()?.(); }
}
function emitProgress(onProgress: ((progress: ResearchProgress) => void) | undefined, node: string, activity: string, current?: number, total?: number) {
    const progress = { node, activity, ...(current === undefined ? {} : { current }), ...(total === undefined ? {} : { total }) };
    onProgress?.(progress);
    try { getWriter()?.({ type: "research:progress", ...progress }); } catch { /* No active graph custom stream in unit tests or direct calls. */ }
}

export function planQueries(profile: IdeaProfile, attempt = 1, options: { maxQueries?: number; mode?: "products" | "technology" | "approaches"; feedback?: string; productName?: string } = {}): string[] {
    const year = new Date().getFullYear();
    const idea = defaultProfile(profile);
    const category = profile.category || profile.domain || idea;
    const keywords = profile.searchKeywords.slice(0, 4).join(" ");
    const features = profile.keyFeatures.slice(0, 3).join(" ");
    const mode = options.mode ?? "products";
    if (options.productName) {
        const product = options.productName;
        return [
            `${product} official product website features pricing ${year}`,
            `${product} independent reviews limitations cons complaints ${year}`,
        ].slice(0, options.maxQueries ?? 3);
    }
    let queries: string[];
    if (mode === "technology") {
        const areas = profile.searchKeywords.slice(0, 5);
        queries = [
            `best ${category} technologies tools ${year}`,
            `open source ${category} libraries official documentation ${year}`,
            `${features || category} APIs SDKs official docs ${year}`,
            `managed ${category} services comparison ${year}`,
            `hardware and mobile options for ${idea} ${year}`,
            ...areas.map((area) => `${area} tools libraries documentation ${year}`),
            `privacy offline deployment options for ${category} ${year}`,
        ];
    } else if (mode === "approaches") {
        queries = [
            `different ways to build ${idea} ${year}`,
            `alternative approaches to ${category} ${year}`,
            `${profile.targetUsers.join(" ")} ${category} underserved needs ${year}`,
        ];
    } else {
        queries = [
            `best ${category} tools products ${year}`,
            `${profile.coreIdea} alternatives competitors ${year}`,
            `${features || category} competing products ${year}`,
            `${category} product comparison ${year}`,
            `${category} product reviews complaints limitations ${year}`,
            `adjacent products for ${profile.targetUsers.join(" ")} ${category} ${year}`,
            `${keywords || category} open source and managed product alternatives ${year}`,
            `${profile.domain || category} apps services competitors ${year}`,
        ];
    }
    if (attempt > 1) {
        const feedback = options.feedback?.trim();
        const wideners = feedback?.toLocaleLowerCase().includes("source")
            ? [`${category} official product pages ${year}`, `${category} independent reviews comparison ${year}`]
            : feedback?.toLocaleLowerCase().includes("product")
                ? [`adjacent alternatives to ${category} ${year}`, `${category} niche and open source competitors ${year}`]
                : [`${category} new and emerging alternatives ${year}`, `${profile.targetUsers.join(" ")} ${category} user discussions ${year}`];
        queries = [...wideners, ...queries.slice(2).reverse()];
    }
    const max = Math.max(1, Math.min(20, options.maxQueries ?? getEnv().RESEARCH_MAX_QUERIES));
    return [...new Map(queries.map((query) => [normalizeQuery(query), query])).values()].slice(0, max);
}

export function dedupeAndRank(results: TavilyResult[], limit = 50): TavilyResult[] {
    const byUrl = new Map<string, TavilyResult>();
    const titleKeys = new Set<string>();
    for (const result of results) {
        let url: string;
        try { const parsed = new URL(result.url); parsed.hash = ""; url = parsed.toString().replace(/\/$/u, ""); } catch { continue; }
        const titleKey = normalizeQuery(result.title);
        if (!titleKey || byUrl.has(url) || titleKeys.has(titleKey)) continue;
        byUrl.set(url, { ...result, url });
        titleKeys.add(titleKey);
    }
    const current = Date.now();
    return [...byUrl.values()].sort((a, b) => {
        const score = (item: TavilyResult) => {
            const relevance = item.score ?? 0.45;
            const date = item.published_date ? Date.parse(item.published_date) : Number.NaN;
            const recency = Number.isFinite(date) ? Math.max(0, 1 - (current - date) / (18 * 30 * 24 * 60 * 60 * 1000)) * 0.12 : 0;
            return relevance + recency;
        };
        return score(b) - score(a);
    }).slice(0, limit);
}

export function enforceClaimEvidence<T extends EvidenceClaim>(claims: T[], evidenceUrls: ReadonlySet<string>): { claims: T[]; dropped: number } {
    const safe = claims.flatMap((claim) => {
        const sourceUrls = [...new Set(claim.sourceUrls.filter((url) => evidenceUrls.has(url)))];
        return claim.text.trim() && sourceUrls.length ? [{ ...claim, text: claim.text.trim(), sourceUrls }] : [];
    });
    return { claims: safe, dropped: claims.length - safe.length };
}

export function createResearchSession(input: { runId: string; node: string; onProgress?: (progress: ResearchProgress) => void }) {
    const state = runState(input.runId);
    const trace: ResearchTrace = { queries: [], urlsExtracted: [], urlsVerified: [], droppedClaims: 0 };
    const env = getEnv();
    const maxCalls = env.RESEARCH_MAX_SEARCH_CALLS;
    const concurrency = env.RESEARCH_CONCURRENCY;
    const timeoutMs = env.RESEARCH_TIMEOUT_MS;
    const options: Omit<TavilySearchOptions, "includeDomains" | "excludeDomains" | "timeRange"> = { searchDepth: env.RESEARCH_SEARCH_DEPTH, maxResults: 9, timeoutMs };
    return {
        planQueries: (profile: IdeaProfile, attempt: number, planner: Parameters<typeof planQueries>[2] = {}) => planQueries(profile, attempt, { ...planner, maxQueries: planner.maxQueries ?? env.RESEARCH_MAX_QUERIES }),
        async search(query: string, searchOptions: TavilySearchOptions = {}) {
            const key = normalizeQuery(`${query}|${JSON.stringify(searchOptions)}`);
            const started = Date.now();
            let promise = state.searchCache.get(key);
            if (!promise) {
                if (state.calls >= maxCalls) return { results: [] as TavilyResult[], trace: { q: query, resultCount: 0, ms: 0 } };
                state.calls += 1;
                promise = withConcurrency(state, concurrency, () => searchTavily(query, [], { ...options, ...searchOptions }));
                state.searchCache.set(key, promise);
            }
            let results: TavilyResult[];
            try { results = await promise; } catch { results = []; }
            const entry = { q: query, resultCount: results.length, ms: Date.now() - started };
            trace.queries.push(entry);
            return { results, trace: entry };
        },
        async searchMany(queries: string[], options: TavilySearchOptions = {}) {
            let completed = 0;
            const all = await Promise.all(queries.map(async (query) => {
                completed += 1;
                emitProgress(input.onProgress, input.node, `Searching for ${input.node === "similarProductsResearcherAgent" ? "similar products" : input.node === "summaryGenAgent" ? "alternate approaches" : "technologies"} (${completed} of ${queries.length} queries)`, completed, queries.length);
                return (await this.search(query, options)).results;
            }));
            return dedupeAndRank(all.flat());
        },
        async extract(urls: string[], query: string) {
            const unique = [...new Set(urls)].slice(0, 20);
            const key = normalizeQuery(unique.join("|"));
            let promise = state.extractCache.get(key);
            if (!promise) {
                if (state.calls >= maxCalls) return [] as TavilyExtractResult[];
                state.calls += 1;
                promise = withConcurrency(state, concurrency, () => extractTavily(unique, query, { extractDepth: "advanced", timeoutMs }));
                state.extractCache.set(key, promise);
            }
            let extracted: TavilyExtractResult[];
            try { extracted = await promise; } catch { extracted = []; }
            trace.urlsExtracted.push(...extracted.map((item) => item.url));
            return extracted;
        },
        async verifyUrls(urls: string[], query: string) {
            const extracted = await this.extract(urls, query);
            const verified = extracted.map((item) => item.url);
            trace.urlsVerified.push(...verified);
            return new Set(verified);
        },
        dropClaims(count: number) { trace.droppedClaims += count; },
        snapshot(): ResearchTrace {
            return { queries: [...trace.queries], urlsExtracted: [...new Set(trace.urlsExtracted)], urlsVerified: [...new Set(trace.urlsVerified)], droppedClaims: trace.droppedClaims };
        },
        emit(activity: string, current?: number, total?: number) { emitProgress(input.onProgress, input.node, activity, current, total); },
    };
}

export function resultText(result: TavilyResult | TavilyExtractResult): string {
    return ("raw_content" in result && result.raw_content ? result.raw_content : result.content).slice(0, 20_000);
}
export function diversifyByDomain(results: TavilyResult[], perDomain = 3): TavilyResult[] {
    const counts = new Map<string, number>();
    return results.filter((result) => {
        const domain = domainFor(result.url);
        const count = counts.get(domain) ?? 0;
        if (count >= perDomain) return false;
        counts.set(domain, count + 1);
        return true;
    });
}
