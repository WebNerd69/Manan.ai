import { describe, expect, it } from "vitest";
import { dayToDayClassifierPrompt } from "./dayToDayClassifier.prompt";

describe("dayToDayClassifierAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(dayToDayClassifierPrompt.length).toBeGreaterThan(10);
  });
});
