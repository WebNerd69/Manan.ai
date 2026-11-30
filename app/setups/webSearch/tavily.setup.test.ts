import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/app/config/env.config", () => ({ getEnv: () => ({ TAVILY_API_KEY: "test-key" }) }));
import { extractTavily, searchTavily } from "./tavily.setup";

describe("Tavily setup boundary", () => {
  const originalTavilyKey = process.env.TAVILY_API_KEY;
  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalTavilyKey === undefined) delete process.env.TAVILY_API_KEY; else process.env.TAVILY_API_KEY = originalTavilyKey;
  });
  it("uses documented advanced search, domain, result-count and recency parameters", async () => {
    process.env.TAVILY_API_KEY = "test-key";
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ results: [{ title: "Page", url: "https://docs.example/page", content: "Relevant", score: 0.9, published_date: "2026-10-20" }] }) });
    vi.stubGlobal("fetch", fetchMock);
    const results = await searchTavily("live transcription API 2026", ["docs.example"], { searchDepth: "advanced", maxResults: 9, excludeDomains: ["spam.example"], timeRange: "year", timeoutMs: 1_500 });
    const [, request] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(request.body)) as Record<string, unknown>;
    expect((request.headers as Record<string, string>).authorization).toBe("Bearer test-key");
    expect(body).toMatchObject({ query: "live transcription API 2026", search_depth: "advanced", max_results: 9, include_domains: ["docs.example"], exclude_domains: ["spam.example"], time_range: "year" });
    expect(results[0]?.score).toBe(0.9);
  });
  it("extracts selected URLs in markdown with advanced depth", async () => {
    process.env.TAVILY_API_KEY = "test-key";
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ results: [{ url: "https://docs.example/page", raw_content: "Full page", content: "Full page" }], failed_results: [] }) });
    vi.stubGlobal("fetch", fetchMock);
    const result = await extractTavily(["https://docs.example/page", "https://docs.example/page"], "official documentation", { extractDepth: "advanced", timeoutMs: 1_500 });
    const [, request] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(request.body))).toMatchObject({ urls: ["https://docs.example/page"], query: "official documentation", extract_depth: "advanced", format: "markdown", chunks_per_source: 3 });
    expect(result[0]?.raw_content).toBe("Full page");
  });
});
