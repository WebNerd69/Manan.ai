import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getMongoDb: vi.fn() }));
vi.mock("@/setups/db/mongodb.setup", () => ({ getMongoDb: mocks.getMongoDb }));
import { ensureChatSession } from "./chat.service";

describe("lazy user-scoped chat sessions", () => {
    beforeEach(() => vi.clearAllMocks());
    it("creates a session only when invoked for first send", async () => {
        const findOne = vi.fn().mockResolvedValue(null);
        const updateOne = vi.fn().mockResolvedValue({ upsertedCount: 1 });
        mocks.getMongoDb.mockResolvedValue({ collection: () => ({ findOne, updateOne }) });
        await ensureChatSession("owner-a", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
        expect(findOne).toHaveBeenCalledWith({ sessionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", userId: { $ne: "owner-a" } }, { projection: { _id: 1 } });
        expect(updateOne).toHaveBeenCalledWith({ userId: "owner-a", sessionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", type: "session" }, expect.objectContaining({ $setOnInsert: expect.objectContaining({ title: "New chat", titleLocked: false }) }), { upsert: true });
    });
    it("returns the neutral not-found error for another user's session", async () => {
        const findOne = vi.fn().mockResolvedValue({ _id: "foreign" });
        const updateOne = vi.fn();
        mocks.getMongoDb.mockResolvedValue({ collection: () => ({ findOne, updateOne }) });
        await expect(ensureChatSession("owner-a", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")).rejects.toMatchObject({ code: "NOT_FOUND", status: 404, message: "Chat session not found" });
        expect(updateOne).not.toHaveBeenCalled();
    });
});
