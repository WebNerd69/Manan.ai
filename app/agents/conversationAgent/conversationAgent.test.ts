import { describe, expect, it } from "vitest";
import { ConversationAgentInputSchema } from "./conversationAgent.schema";

describe("conversation agent boundary", () => {
  it("requires a message and accepts retrieved sources", () => {
    expect(ConversationAgentInputSchema.safeParse({ message: "question", context: [], memory: [] }).success).toBe(true);
    expect(ConversationAgentInputSchema.safeParse({ message: "", context: [], memory: [] }).success).toBe(false);
  });
});
