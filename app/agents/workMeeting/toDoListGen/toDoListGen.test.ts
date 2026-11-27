import { describe, expect, it } from "vitest";
import { toDoListGenPrompt } from "./toDoListGen.prompt";

describe("toDoListGenAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(toDoListGenPrompt.length).toBeGreaterThan(10);
  });
});
