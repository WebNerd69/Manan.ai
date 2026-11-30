import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getMongoDb: vi.fn(), addLangCacheEntry: vi.fn(), deleteLangCacheConversation: vi.fn() }));
vi.mock("@/setups/db/mongodb.setup", () => ({ getMongoDb: mocks.getMongoDb }));
vi.mock("@/setups/cache/redisIrisLangCache.setup", async () => {
    const actual = await vi.importActual<typeof import("@/setups/cache/redisIrisLangCache.setup")>("@/setups/cache/redisIrisLangCache.setup");
    return { ...actual, addLangCacheEntry: mocks.addLangCacheEntry, deleteLangCacheConversation: mocks.deleteLangCacheConversation };
});

import { buildRagDocument, reindexConversation } from "./appContext.service";

const conversationId = "0123456789abcdef01234567";
const outputRecords = [
    { _id: new ObjectId("1123456789abcdef01234567"), nodeId: "summarySynthesizerAgent", title: "Lecture", markdown: "## Summary\n\nComplete summary", structured: { sections: [{ title: "Formula", formula: "E=mc²" }, { title: "Concept", text: "mass energy" }] }, flags: [{ type: "verify", detail: "Check date" }], sources: ["https://docs.example.edu"] },
    { _id: new ObjectId("2123456789abcdef01234567"), nodeId: "flashcardGenAgent", title: "Cards", markdown: "Cards ready", structured: { cards: [{ question: "What?", answer: "This" }] } },
    { _id: new ObjectId("3123456789abcdef01234567"), nodeId: "mindmapGenAgent", title: "Mindmap", markdown: "Map", structured: { root: "Root", children: ["Branch"] } },
    { _id: new ObjectId("4123456789abcdef01234567"), nodeId: "flowchartGenAgent", title: "Flow", markdown: "Flow", structured: { edges: [{ from: "A", to: "B" }] } },
    { _id: new ObjectId("5123456789abcdef01234567"), nodeId: "graphGenAgent", title: "Graph", markdown: "Graph", structured: { equation: "y=x", domain: "all reals", labels: ["x", "y"] } },
    { _id: new ObjectId("6123456789abcdef01234567"), nodeId: "resourceGathererAgent", title: "Research", markdown: "Medicine uses", structured: { products: [{ name: "Item", pros: ["good"], cons: ["cost"] }], technologies: [{ name: "Tool", docsUrl: "https://docs.example.com" }], medicines: [{ name: "Med", does: "helps", sideEffects: ["nausea"] }], thingsToRemember: ["Bring ID"] } },
];

function mockDatabase() {
    const conversation = { _id: new ObjectId(conversationId), userId: "owner-a", category: "classroom", subCategory: "physics", language: "en", recordedAt: new Date("2026-11-29T10:00:00Z"), latestRunId: "run-1", ragVersion: 0, personalizedSummary: "Personalized point", transcript: { text: "exact spoken words", language: "en" } };
    const rows: Record<string, unknown[]> = { outputs: outputRecords, tasks: [{ task: "Review", owner: "Ari", due: "2026-12-01", done: true }], listItems: [{ text: "Milk", type: "buy", quantity: 2, checked: false }, { text: "Chair", type: "sell", checked: true }], reminders: [{ title: "Appointment", date: "2026-12-02", flag: "needs_review" }] };
    const calls: Array<{ collection: string; operation: string; args: unknown[] }> = [];
    const db = { collection: (name: string) => ({
        findOne: async () => name === "conversations" ? conversation : null,
        find: () => ({ sort: () => ({ limit: () => ({ toArray: async () => rows[name] ?? [] }), toArray: async () => rows[name] ?? [] }) }),
        deleteMany: async (...args: unknown[]) => { calls.push({ collection: name, operation: "deleteMany", args }); return { deletedCount: 2 }; },
        insertMany: async (...args: unknown[]) => { calls.push({ collection: name, operation: "insertMany", args }); return {}; },
        updateOne: async (...args: unknown[]) => { calls.push({ collection: name, operation: "updateOne", args }); return { matchedCount: 1 }; },
    }) };
    return { db, calls };
}

describe("complete conversation RAG documents", () => {
    beforeEach(() => { vi.clearAllMocks(); });

    it("covers output markdown, structures, live checklist state, citations, flags, and transcript", async () => {
        const { db } = mockDatabase();
        mocks.getMongoDb.mockResolvedValue(db);
        const [document, transcript] = await buildRagDocument("owner-a", conversationId);
        expect(document.markdown).toContain("**Sub-category:** physics");
        for (const part of ["Complete summary", "E=mc²", "mass energy", "What?", "This", "Branch", "A", "y=x", "all reals", "https://docs.example.edu", "verify", "Review", "Ari", "2026-12-01", "Milk", "Chair", "Appointment", "needs_review", "Personalized point", "good", "cost", "https://docs.example.com", "helps", "nausea", "Bring ID"]) expect(document.markdown).toContain(part);
        expect(transcript.kind).toBe("transcript");
        expect(transcript.markdown).toContain("exact spoken words");
        expect(document.chunks.every((chunk) => chunk.startsWith("Lecture — conversation — "))).toBe(true);
    });

    it("replaces the user's previous chunks and indexes only owner-scoped documents", async () => {
        const { db, calls } = mockDatabase();
        mocks.getMongoDb.mockResolvedValue(db);
        mocks.addLangCacheEntry.mockResolvedValue(undefined);
        mocks.deleteLangCacheConversation.mockResolvedValue(undefined);
        await reindexConversation("owner-a", conversationId);
        expect(calls).toContainEqual({ collection: "appContext", operation: "deleteMany", args: [{ userId: "owner-a", conversationId, kind: { $in: ["conversation", "transcript"] } }] });
        expect(mocks.deleteLangCacheConversation).toHaveBeenCalledWith("owner-a", conversationId);
        expect(mocks.addLangCacheEntry).toHaveBeenCalledWith(expect.objectContaining({ userId: "owner-a", conversationId, kind: "conversation", docId: `${conversationId}:conversation:v1`, chunkIndex: 0, totalChunks: expect.any(Number) }));
    });
});
