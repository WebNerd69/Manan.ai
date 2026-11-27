import { describe, expect, it } from "vitest";
import { resourceGathererPrompt } from "./resourceGatherer.prompt";

describe("resourceGathererAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(resourceGathererPrompt.length).toBeGreaterThan(10);
  });
});
