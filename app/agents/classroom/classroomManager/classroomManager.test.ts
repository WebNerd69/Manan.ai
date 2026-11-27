import { describe, expect, it } from "vitest";
import { classroomManagerPrompt } from "./classroomManager.prompt";

describe("classroomManagerAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(classroomManagerPrompt.length).toBeGreaterThan(10);
  });
});
