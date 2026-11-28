import { describe, expect, it } from "vitest";
import { resolveChatConversationScope } from "./chatScope";

describe("chat conversation scope", () => {
  const conversations = [
    { _id: "0123456789abcdef01234567", status: "completed" as const },
    { id: "0123456789abcdef01234568", status: "completed" as const },
  ];

  it("accepts a requested conversation owned by the current conversation list", () => {
    expect(resolveChatConversationScope("0123456789abcdef01234568", conversations)).toBe("0123456789abcdef01234568");
  });

  it("falls back to all conversations for missing or unknown IDs", () => {
    expect(resolveChatConversationScope(null, conversations)).toBe("");
    expect(resolveChatConversationScope("outside-scope", conversations)).toBe("");
  });
});
