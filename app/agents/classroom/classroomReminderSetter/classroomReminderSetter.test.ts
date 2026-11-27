import { describe, expect, it } from "vitest";
import { classroomReminderSetterPrompt } from "./classroomReminderSetter.prompt";

describe("classroomReminderSetterAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(classroomReminderSetterPrompt.length).toBeGreaterThan(10);
  });
});
