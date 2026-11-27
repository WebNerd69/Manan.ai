import { describe, expect, it } from "vitest";
import { brainstormingPrompt } from "./brainstorming.prompt";

describe("brainstormingAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(brainstormingPrompt.length).toBeGreaterThan(10);
  });
});
