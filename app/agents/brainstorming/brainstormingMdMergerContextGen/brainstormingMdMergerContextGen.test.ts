import { describe, expect, it } from "vitest";
import { brainstormingMdMergerContextGenPrompt } from "./brainstormingMdMergerContextGen.prompt";

describe("brainstormingMdMergerContextGenAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(brainstormingMdMergerContextGenPrompt.length).toBeGreaterThan(10);
  });
});
