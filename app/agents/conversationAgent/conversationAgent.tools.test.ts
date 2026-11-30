import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getModel: vi.fn(), listChatAmendments: vi.fn(), searchAppContext: vi.fn(), getMongoDb: vi.fn() }));
vi.mock("@/setups/llm/gemini.setup", () => ({ getModel: mocks.getModel }));
vi.mock("@/setups/db/mongodb.setup", () => ({ getMongoDb: mocks.getMongoDb }));
vi.mock("@/services/appContext/appContext.service", () => ({ searchAppContext: mocks.searchAppContext }));
vi.mock("@/services/chat/amendments.service", () => ({ listChatAmendments: mocks.listChatAmendments, appendChatInstruction: vi.fn(), revokeChatInstruction: vi.fn() }));
import { streamConversationAnswer, type ConversationTurnEvent } from "./conversationAgent.agent";

const base = { context: [], memory: [], userId: "owner-a", sessionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", userMessageId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" };
async function answer(message: string, responses: unknown[]) {
    const invoke = vi.fn().mockImplementation(async () => responses.shift());
    const model = { bindTools: vi.fn().mockReturnThis(), invoke };
    mocks.getModel.mockReturnValue(model);
    const events: ConversationTurnEvent[] = [];
    for await (const event of streamConversationAnswer({ ...base, message })) events.push(event);
    return { events, model };
}

describe("conversation retrieval tools", () => {
    beforeEach(() => { vi.clearAllMocks(); mocks.listChatAmendments.mockResolvedValue([]); mocks.searchAppContext.mockResolvedValue([]); });

    it.each(["hi", "explain recursion"])('answers "%s" without choosing retrieval', async (message) => {
        const { events, model } = await answer(message, [{ content: "Here is a direct answer.", tool_calls: [] }]);
        expect(events.map((event) => event.type).every((type) => type === "token")).toBe(true);
        expect(events.map((event) => event.type === "token" ? event.token : "").join("")).toBe("Here is a direct answer.");
        expect(mocks.searchAppContext).not.toHaveBeenCalled();
        expect(model.bindTools).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ name: "retrieveAppContext" })]));
    });

    it("retrieves for a recording question and still answers when retrieval is empty", async () => {
        const { events } = await answer("What did the doctor say about timing?", [
            { content: "", tool_calls: [{ name: "retrieveAppContext", args: { query: "doctor timing" }, id: "call-1" }] },
            { content: "I couldn't find that in your notes. In general, follow the label or ask your clinician.", tool_calls: [] },
        ]);
        expect(mocks.searchAppContext).toHaveBeenCalledWith("owner-a", "doctor timing", 8);
        expect(events.filter((event) => event.type === "token").length).toBeGreaterThan(0);
        expect(events.some((event) => event.type === "sources")).toBe(false);
    });
});
