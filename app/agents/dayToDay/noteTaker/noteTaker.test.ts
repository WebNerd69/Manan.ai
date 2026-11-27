import { describe, expect, it } from "vitest";
import { noteTakerPrompt } from "./noteTaker.prompt";

describe("noteTakerAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(noteTakerPrompt.length).toBeGreaterThan(10);
  });
});
