import { describe, expect, it } from "vitest";
import { brainstormingManagerPrompt } from "./brainstormingManager.prompt";

describe("brainstormingManagerAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(brainstormingManagerPrompt.length).toBeGreaterThan(10);
  });
});
