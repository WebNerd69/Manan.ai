import { describe, expect, it } from "vitest";
import { mindmapGenPrompt } from "./mindmapGen.prompt";

describe("mindmapGenAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(mindmapGenPrompt.length).toBeGreaterThan(10);
  });
});
