import { describe, expect, it } from "vitest";
import { graphGenPrompt } from "./graphGen.prompt";

describe("graphGenAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(graphGenPrompt.length).toBeGreaterThan(10);
  });
});
