import { describe, expect, it } from "vitest";
import { listMakerPrompt } from "./listMaker.prompt";

describe("listMakerAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(listMakerPrompt.length).toBeGreaterThan(10);
  });
});
