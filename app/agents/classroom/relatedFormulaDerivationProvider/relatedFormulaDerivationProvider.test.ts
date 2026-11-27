import { describe, expect, it } from "vitest";
import { relatedFormulaDerivationProviderPrompt } from "./relatedFormulaDerivationProvider.prompt";

describe("relatedFormulaDerivationProviderAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(relatedFormulaDerivationProviderPrompt.length).toBeGreaterThan(10);
  });
});
