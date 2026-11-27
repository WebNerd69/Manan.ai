import { describe, expect, it } from "vitest";
import { infographicGeneratorPrompt } from "./infographicGenerator.prompt";

describe("infographicGeneratorAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(infographicGeneratorPrompt.length).toBeGreaterThan(10);
  });
});
