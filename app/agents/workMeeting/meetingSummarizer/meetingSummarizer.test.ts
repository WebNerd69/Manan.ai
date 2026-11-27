import { describe, expect, it } from "vitest";
import { meetingSummarizerPrompt } from "./meetingSummarizer.prompt";

describe("meetingSummarizerAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(meetingSummarizerPrompt.length).toBeGreaterThan(10);
  });
});
