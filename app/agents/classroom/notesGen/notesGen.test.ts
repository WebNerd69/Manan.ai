import { describe, expect, it } from "vitest";
import { notesGenPrompt } from "./notesGen.prompt";

describe("notesGenAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(notesGenPrompt.length).toBeGreaterThan(10);
  });
});
