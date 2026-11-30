import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ search: vi.fn(), extract: vi.fn(), maxCalls: 40 }));
vi.mock("@/config/env.config", () => ({ getEnv: () => ({ RESEARCH_SEARCH_DEPTH: "advanced", RESEARCH_MAX_QUERIES: 10, RESEARCH_MAX_PRODUCTS: 6, RESEARCH_CONCURRENCY: 3, RESEARCH_MAX_SEARCH_CALLS: mocks.maxCalls, RESEARCH_TIMEOUT_MS: 2_000 }) }));
vi.mock("@/setups/webSearch/tavily.setup", () => ({ searchTavily: mocks.search, extractTavily: mocks.extract }));
import { createResearchSession, dedupeAndRank, diversifyByDomain, enforceClaimEvidence, planQueries, type IdeaProfile } from "./brainstormingResearch.service";

const profile: IdeaProfile = { coreIdea: "AI voice transcriber for students", targetUsers: ["students"], domain: "education", category: "speech-to-text tools", keyFeatures: ["real-time", "lecture summaries"], constraints: ["mobile"], searchKeywords: ["transcription", "speech recognition", "summaries"] };

describe("brainstorming web research utilities", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.maxCalls = 40; mocks.search.mockResolvedValue([]); mocks.extract.mockResolvedValue([]); });
  it("plans date-aware, diverse query angles and adapts queries after manager feedback", () => {
    const initial = planQueries(profile, 1, { mode: "products", maxQueries: 8 });
    const retry = planQueries(profile, 2, { mode: "products", maxQueries: 8, feedback: "Need more independent sources and products." });
    expect(initial).toHaveLength(8);
    expect(new Set(initial.map((query) => query.toLowerCase())).size).toBeGreaterThanOrEqual(6);
    expect(initial.every((query) => query.includes(String(new Date().getFullYear())))).toBe(true);
    expect(retry).not.toEqual(initial);
    expect(retry.some((query) => query.includes("independent reviews"))).toBe(true);
  });
  it("deduplicates pages and ranks relevant recent results", () => {
    const results = dedupeAndRank([
      { title: "Low score", url: "https://a.example/low", content: "", score: 0.1 },
      { title: "High score", url: "https://b.example/high", content: "", score: 0.9, published_date: new Date().toISOString() },
      { title: "High score", url: "https://b.example/copy", content: "", score: 0.8 },
    ]);
    expect(results.map((result) => result.title)).toEqual(["High score", "Low score"]);
    expect(diversifyByDomain([
      { title: "a1", url: "https://same.example/1", content: "", score: 1 },
      { title: "a2", url: "https://www.same.example/2", content: "", score: 0.9 },
      { title: "b", url: "https://other.example/1", content: "", score: 0.8 },
    ], 1).map((result) => result.title)).toEqual(["a1", "b"]);
  });
  it("drops factual claims without evidence and rejects URLs outside retrieved results", () => {
    const result = enforceClaimEvidence([
      { text: "Supported", sourceUrls: ["https://docs.example/guide"] },
      { text: "Unsupported", sourceUrls: [] },
      { text: "Wrong source", sourceUrls: ["https://invented.example/page"] },
    ], new Set(["https://docs.example/guide"]));
    expect(result.claims).toEqual([{ text: "Supported", sourceUrls: ["https://docs.example/guide"] }]);
    expect(result.dropped).toBe(2);
  });
  it("caches identical calls, enforces the configured advanced parameters, and verifies extracted links", async () => {
    mocks.search.mockResolvedValue([{ title: "Result", url: "https://docs.example/a", content: "Snippet", score: 0.8 }]);
    mocks.extract.mockResolvedValue([{ url: "https://docs.example/a", raw_content: "Full page", content: "Full page" }]);
    const session = createResearchSession({ runId: "unit-research-cache", node: "similarProductsResearcherAgent" });
    const first = await session.search("voice transcription tools 2026");
    await session.search("voice transcription tools 2026");
    const extracted = await session.extract(["https://docs.example/a"], "features");
    const verified = await session.verifyUrls(["https://docs.example/a"], "verify");
    expect(first.results).toHaveLength(1);
    expect(extracted[0]?.raw_content).toBe("Full page");
    expect(verified.has("https://docs.example/a")).toBe(true);
    expect(mocks.search).toHaveBeenCalledTimes(1);
    expect(mocks.search).toHaveBeenCalledWith("voice transcription tools 2026", [], expect.objectContaining({ searchDepth: "advanced", maxResults: 9 }));
    expect(mocks.extract).toHaveBeenCalledTimes(1);
    expect(session.snapshot().urlsVerified).toContain("https://docs.example/a");
  });
  it("enforces a per-run search and extraction call budget", async () => {
    mocks.maxCalls = 1;
    const session = createResearchSession({ runId: "unit-research-budget", node: "brainstormingTechResearcherAgent" });
    const first = await session.search("first distinct query");
    const second = await session.search("second distinct query");
    const extract = await session.extract(["https://docs.example/a"], "extract source");
    expect(first.results).toEqual([]);
    expect(second.results).toEqual([]);
    expect(extract).toEqual([]);
    expect(mocks.search).toHaveBeenCalledTimes(1);
    expect(mocks.extract).not.toHaveBeenCalled();
  });
});
