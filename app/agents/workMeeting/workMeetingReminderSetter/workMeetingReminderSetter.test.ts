import { describe, expect, it } from "vitest";
import { workMeetingReminderSetterPrompt } from "./workMeetingReminderSetter.prompt";

describe("workMeetingReminderSetterAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(workMeetingReminderSetterPrompt.length).toBeGreaterThan(10);
  });
});
