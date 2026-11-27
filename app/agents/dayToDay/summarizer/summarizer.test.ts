import { describe, expect, it } from "vitest";
import { summarizerPrompt } from "./summarizer.prompt";

describe("summarizerAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(summarizerPrompt.length).toBeGreaterThan(10);
  });
});
