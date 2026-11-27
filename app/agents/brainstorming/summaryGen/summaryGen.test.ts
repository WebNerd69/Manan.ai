import { describe, expect, it } from "vitest";
import { summaryGenPrompt } from "./summaryGen.prompt";

describe("summaryGenAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(summaryGenPrompt.length).toBeGreaterThan(10);
  });
});
