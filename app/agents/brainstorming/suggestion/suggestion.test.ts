import { describe, expect, it } from "vitest";
import { suggestionPrompt } from "./suggestion.prompt";

describe("suggestionAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(suggestionPrompt.length).toBeGreaterThan(10);
  });
});
