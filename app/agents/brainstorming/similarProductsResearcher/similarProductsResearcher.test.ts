import { describe, expect, it } from "vitest";
import { similarProductsResearcherPrompt } from "./similarProductsResearcher.prompt";

describe("similarProductsResearcherAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(similarProductsResearcherPrompt.length).toBeGreaterThan(10);
  });
});
