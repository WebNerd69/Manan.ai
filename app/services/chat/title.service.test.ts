import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getMongoDb: vi.fn(), getModel: vi.fn() }));
vi.mock("@/setups/db/mongodb.setup", () => ({ getMongoDb: mocks.getMongoDb }));
vi.mock("@/setups/llm/gemini.setup", () => ({ getModel: mocks.getModel }));
import { claimFirstChatTitle, fallbackChatTitle, generateChatTitle, lockFirstChatTitle } from "./title.service";

describe("chat title lock", () => {
    beforeEach(() => vi.clearAllMocks());

    it("uses the first user message fallback when the fast model fails", async () => {
        mocks.getModel.mockReturnValue({ invoke: vi.fn().mockRejectedValue(new Error("timeout")) });
        await expect(generateChatTitle("Please explain photosynthesis in simple language.", "A detailed response")).resolves.toBe("Please explain photosynthesis in simple language");
        expect(fallbackChatTitle("  Hello, world!  ")).toBe("Hello, world");
    });

    it("uses the atomic unlocked filter so a later or concurrent reply cannot replace the title", async () => {
        let session: { title: string; titleLocked: boolean } = { title: "New chat", titleLocked: false };
        const updateOne = vi.fn(async (filter: { titleLocked: { $ne: boolean } }, update: { $set: { title: string; titleLocked: boolean } }) => {
            if (filter.titleLocked.$ne && !session.titleLocked) { session = update.$set; return { modifiedCount: 1 }; }
            return { modifiedCount: 0 };
        });
        const findOne = vi.fn().mockResolvedValue({ _id: "session-id" });
        mocks.getMongoDb.mockResolvedValue({ collection: () => ({ findOne, updateOne }) });
        const results = await Promise.all([lockFirstChatTitle("user-a", "session-a", "Photosynthesis overview"), lockFirstChatTitle("user-a", "session-a", "Another reply title")]);
        expect(results.filter(Boolean)).toHaveLength(1);
        expect(session.titleLocked).toBe(true);
        expect(updateOne).toHaveBeenCalledWith({ _id: "session-id", userId: "user-a", sessionId: "session-a", type: "session", titleLocked: { $ne: true } }, expect.objectContaining({ $set: expect.objectContaining({ titleLocked: true }) }));
    });

    it("lets only one concurrent first reply claim title generation", async () => {
        let state: { titleGenerationStatus?: string; titleGenerationClaimedAt?: Date } = {};
        const updateOne = vi.fn(async (_filter: unknown, update: { $set: { titleGenerationStatus: string; titleGenerationClaimedAt: Date } }) => {
            if (state.titleGenerationStatus === "pending") return { modifiedCount: 0 };
            state = update.$set;
            return { modifiedCount: 1 };
        });
        mocks.getMongoDb.mockResolvedValue({ collection: () => ({ updateOne }) });
        const claims = await Promise.all([claimFirstChatTitle("user-a", "session-a"), claimFirstChatTitle("user-a", "session-a")]);
        expect(claims.filter(Boolean)).toHaveLength(1);
        expect(updateOne).toHaveBeenCalledWith(expect.objectContaining({ titleLocked: { $ne: true }, $or: expect.any(Array) }), expect.objectContaining({ $set: expect.objectContaining({ titleGenerationStatus: "pending" }) }));
    });
});
