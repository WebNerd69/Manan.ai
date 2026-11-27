import { describe, expect, it } from "vitest";
import { summarySynthesizerPrompt } from "./summarySynthesizer.prompt";

describe("summarySynthesizerAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(summarySynthesizerPrompt.length).toBeGreaterThan(10);
  });
});
