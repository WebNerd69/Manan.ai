import { describe, expect, it } from "vitest";
import { classifierPrompt } from "./classifier.prompt";

describe("classifierNode", () => {
  it("defines a focused agent instruction", () => {
    expect(classifierPrompt.length).toBeGreaterThan(10);
  });
});
