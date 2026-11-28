import { describe, expect, it } from "vitest";
import { flattenGroupedOutputs } from "@src/hooks/useConversations";

describe("conversation output API adapter", () => {
  it("flattens the node-keyed response returned by the API route", () => {
    const result = flattenGroupedOutputs({
      notesGenAgent: [{ nodeId: "notesGenAgent", title: "Notes", markdown: "Notes markdown", flags: [], sources: [], attempt: 1 }],
      summarySynthesizerAgent: [{ nodeId: "summarySynthesizerAgent", title: "Full notes", markdown: "Merged markdown", flags: [], sources: [], attempt: 1 }],
    });
    expect(result.map((output) => output.nodeId)).toEqual(["notesGenAgent", "summarySynthesizerAgent"]);
  });
});
