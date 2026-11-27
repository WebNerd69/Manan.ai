import { describe, expect, it } from "vitest";
import { importantConceptsExplainerPrompt } from "./importantConceptsExplainer.prompt";

describe("importantConceptsExplainerAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(importantConceptsExplainerPrompt.length).toBeGreaterThan(10);
  });
});
