import { describe, expect, it } from "vitest";
import { classroomContextPrompt } from "./classroomContext.prompt";

describe("classroomContextNode", () => {
  it("defines a focused agent instruction", () => {
    expect(classroomContextPrompt.length).toBeGreaterThan(10);
  });
});
