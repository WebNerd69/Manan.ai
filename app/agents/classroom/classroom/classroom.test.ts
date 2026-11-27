import { describe, expect, it } from "vitest";
import { classroomPrompt } from "./classroom.prompt";

describe("classroomAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(classroomPrompt.length).toBeGreaterThan(10);
  });
});
