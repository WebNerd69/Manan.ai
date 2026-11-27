import { afterEach, describe, expect, it, vi } from "vitest";
import { searchLangCache } from "@/setups/cache/redisIrisLangCache.setup";

describe("LangCache tenant isolation", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the owner filter and drops results for any other owner", async () => {
    vi.stubEnv("REDIS_IRIS_LANGCACHE_URL", "https://cache.example");
    vi.stubEnv("REDIS_IRIS_LANGCACHE_TOKEN", "test-token");
    vi.stubEnv("REDIS_IRIS_LANGCACHE_CACHE_ID", "cache-id");
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const request = JSON.parse(String(init?.body)) as { attributes: { userId: string } };
      expect(request.attributes.userId).toBe("owner-a");
      return new Response(JSON.stringify({ results: [
        { attributes: { userId: "owner-a", contextId: "context-a" }, score: 0.9 },
        { attributes: { userId: "owner-b", contextId: "context-b" }, score: 0.95 },
      ] }), { status: 200, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(searchLangCache("owner-a", "notes", 5)).resolves.toEqual([{ id: "context-a", score: 0.9 }]);
  });
});
