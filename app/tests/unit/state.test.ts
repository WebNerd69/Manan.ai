import { describe, expect, it } from "vitest";
import { mergeOutputsByKey, resetCategoryOutputs } from "@/graphs/state";

describe("graph state helpers", () => {
  it("merges agent outputs by node key", () => {
    expect(mergeOutputsByKey({ one: { nodeId: "one" } as never }, { two: { nodeId: "two" } as never })).toHaveProperty("one");
    expect(mergeOutputsByKey({}, { two: { nodeId: "two" } as never })).toHaveProperty("two");
  });

  it("clears only the selected category's node keys before redo", () => {
    const result = resetCategoryOutputs({ classroomManagerAgent: {} as never, meetingSummarizerAgent: {} as never }, ["classroomManagerAgent"]);
    expect(result).not.toHaveProperty("classroomManagerAgent");
    expect(result).toHaveProperty("meetingSummarizerAgent");
  });
});
