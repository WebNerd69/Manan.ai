import { describe, expect, it } from "vitest";
import { flowchartGenPrompt } from "./flowchartGen.prompt";

describe("flowchartGenAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(flowchartGenPrompt.length).toBeGreaterThan(10);
  });
});
