import { describe, expect, it } from "vitest";
import { flashcardGenPrompt } from "./flashcardGen.prompt";

describe("flashcardGenAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(flashcardGenPrompt.length).toBeGreaterThan(10);
  });
});
