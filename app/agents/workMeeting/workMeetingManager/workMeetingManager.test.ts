import { describe, expect, it } from "vitest";
import { workMeetingManagerPrompt } from "./workMeetingManager.prompt";

describe("workMeetingManagerAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(workMeetingManagerPrompt.length).toBeGreaterThan(10);
  });
});
