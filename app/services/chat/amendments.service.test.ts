import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getMongoDb: vi.fn(), addLangCacheEntry: vi.fn() }));
vi.mock("@/setups/db/mongodb.setup", () => ({ getMongoDb: mocks.getMongoDb }));
vi.mock("@/setups/cache/redisIrisLangCache.setup", async () => {
    const actual = await vi.importActual<typeof import("@/setups/cache/redisIrisLangCache.setup")>("@/setups/cache/redisIrisLangCache.setup");
    return { ...actual, addLangCacheEntry: mocks.addLangCacheEntry };
});
import { appendChatInstruction, listChatAmendments, revokeChatInstruction } from "./amendments.service";

const userId = "user-a";
const sessionA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const sessionB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const sourceMessageId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function setup() {
    const rows: Array<Record<string, unknown>> = [];
    const counts = new Map<string, number>();
    const db = { collection: (name: string) => name === "chats" ? {
        updateOne: async (filter: { sessionId: string }, update: { $inc: { activeAmendmentCount: number } }) => { const current = counts.get(filter.sessionId) ?? 0; if (current >= 30 && update.$inc.activeAmendmentCount > 0) return { matchedCount: 0 }; counts.set(filter.sessionId, current + update.$inc.activeAmendmentCount); return { matchedCount: 1 }; },
    } : {
        find: (filter: { userId: string; chatSessionId: string; status: string }) => { const cursor = { toArray: async () => rows.filter((row) => row.userId === filter.userId && row.chatSessionId === filter.chatSessionId && row.status === filter.status), sort: () => cursor }; return cursor; },
        findOne: async (filter: { userId: string; chatSessionId: string; status: string; normalized: string }) => rows.find((row) => row.userId === filter.userId && row.chatSessionId === filter.chatSessionId && row.status === filter.status && row.normalized === filter.normalized) ?? null,
        insertOne: async (row: Record<string, unknown>) => { rows.push(row); return {}; },
        countDocuments: async (filter: { chatSessionId: string; status: string }) => rows.filter((row) => row.chatSessionId === filter.chatSessionId && row.status === filter.status).length,
        updateOne: async (filter: { userId: string; chatSessionId: string; id: string; status: string }, update: { $set: { status: string; revokedAt: Date } }) => { const row = rows.find((item) => item.userId === filter.userId && item.chatSessionId === filter.chatSessionId && item.id === filter.id && item.status === filter.status); if (!row) return { matchedCount: 0 }; Object.assign(row, update.$set); return { matchedCount: 1 }; },
    } };
    return { db, rows, counts };
}

describe("chat-specific amendment isolation", () => {
    beforeEach(() => vi.clearAllMocks());
    it("does not write original App Context and keeps notes scoped to their session", async () => {
        const { db } = setup();
        mocks.getMongoDb.mockResolvedValue(db);
        mocks.addLangCacheEntry.mockResolvedValue(undefined);
        const amendment = await appendChatInstruction(userId, sessionA, { instruction: "User correction: dose is 1000 mg", type: "correction", trigger: "user_request", sourceMessageId });
        expect(amendment.status).toBe("active");
        expect(mocks.addLangCacheEntry).toHaveBeenCalledWith(expect.objectContaining({ kind: "instruction", chatSessionId: sessionA, conversationId: `chat:${sessionA}` }));
        await expect(listChatAmendments(userId, sessionB)).resolves.toEqual([]);
        await expect(revokeChatInstruction(userId, sessionA, String(amendment.id))).resolves.toEqual({ id: amendment.id, status: "revoked" });
        await expect(listChatAmendments(userId, sessionA)).resolves.toEqual([]);
    });

    it("enforces the active amendment cap", async () => {
        const { db } = setup();
        mocks.getMongoDb.mockResolvedValue(db);
        mocks.addLangCacheEntry.mockResolvedValue(undefined);
        for (let index = 0; index < 30; index += 1) await appendChatInstruction(userId, sessionA, { instruction: `Preference: unique-item-${index}-xyz`, type: "preference", trigger: "user_request", sourceMessageId });
        await expect(appendChatInstruction(userId, sessionA, { instruction: "One more preference outside the cap", type: "preference", trigger: "user_request", sourceMessageId })).rejects.toThrow(/30 active notes/i);
    });
});
