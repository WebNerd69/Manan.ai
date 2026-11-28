import { describe, expect, it } from "vitest";
import { workspaceSourceHref } from "./sourceCitation";

describe("workspaceSourceHref", () => {
  it("opens the cited output node in its source conversation", () => {
    expect(workspaceSourceHref({ conversationId: "abc123", sourceNode: "summarySynthesizerAgent" })).toBe("/conversations/abc123?nodeId=summarySynthesizerAgent");
  });

  it("keeps backward compatibility when a citation has no node", () => {
    expect(workspaceSourceHref({ conversationId: "abc123" })).toBe("/conversations/abc123");
  });
});
