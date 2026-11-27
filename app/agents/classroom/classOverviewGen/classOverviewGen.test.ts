import { describe, expect, it } from "vitest";
import { classOverviewGenPrompt } from "./classOverviewGen.prompt";

describe("classOverviewGenAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(classOverviewGenPrompt.length).toBeGreaterThan(10);
  });
});
