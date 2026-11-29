import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getMongoDb: vi.fn(),
  searchLangCache: vi.fn(),
}));

vi.mock("@/setups/db/mongodb.setup", () => ({
  getMongoDb: mocks.getMongoDb,
}));

vi.mock("@/setups/cache/redisIrisLangCache.setup", async () => {
  const actual = await vi.importActual<typeof import("@/setups/cache/redisIrisLangCache.setup")>(
    "@/setups/cache/redisIrisLangCache.setup",
  );
  return { ...actual, searchLangCache: mocks.searchLangCache };
});

import { searchAppContext } from "@/services/appContext/appContext.service";

describe("app context retrieval fallback", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("searches MongoDB when the cache returns no matches", async () => {
    const entry = {
      id: "context-1",
      userId: "user-1",
      conversationId: "conversation-1",
      category: "classroom",
      sourceNode: "summary",
      kind: "generated_output",
      title: "Mitosis notes",
      markdown: "# Mitosis",
      contextSummary: "Notes about cell division",
      language: "English",
      createdAt: new Date("2026-11-28T12:00:00.000Z"),
    };
    const toArray = vi.fn().mockResolvedValue([entry]);
    const limit = vi.fn().mockReturnValue({ toArray });
    const sort = vi.fn().mockReturnValue({ limit });
    const find = vi.fn().mockReturnValue({ sort });
    mocks.getMongoDb.mockResolvedValue({ collection: () => ({ find }) });
    mocks.searchLangCache.mockResolvedValue([]);

    await expect(searchAppContext("user-1", "mitosis", 5)).resolves.toMatchObject([
      { id: "context-1", score: 1 },
    ]);
    expect(find).toHaveBeenCalledWith({ userId: "user-1" });
  });

  it("falls back when cache IDs cannot be hydrated from MongoDB", async () => {
    const entry = {
      id: "context-1",
      userId: "user-1",
      conversationId: "conversation-1",
      category: "classroom",
      sourceNode: "summary",
      kind: "generated_output",
      title: "Mitosis notes",
      markdown: "# Mitosis",
      contextSummary: "Notes about cell division",
      language: "English",
      createdAt: new Date("2026-11-28T12:00:00.000Z"),
    };
    const find = vi.fn()
      .mockReturnValueOnce({ toArray: vi.fn().mockResolvedValue([]) })
      .mockReturnValueOnce({
        sort: () => ({
          limit: () => ({ toArray: vi.fn().mockResolvedValue([entry]) }),
        }),
      });
    mocks.getMongoDb.mockResolvedValue({ collection: () => ({ find }) });
    mocks.searchLangCache.mockResolvedValue([{ id: "stale-context", score: 0.9 }]);

    await expect(searchAppContext("user-1", "mitosis", 5)).resolves.toMatchObject([
      { id: "context-1", score: 1 },
    ]);
    expect(find).toHaveBeenNthCalledWith(2, { userId: "user-1" });
  });
});
