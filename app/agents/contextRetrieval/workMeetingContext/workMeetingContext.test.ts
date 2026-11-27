import { describe, expect, it } from "vitest";
import { workMeetingContextPrompt } from "./workMeetingContext.prompt";

describe("workMeetingContextNode", () => {
  it("defines a focused agent instruction", () => {
    expect(workMeetingContextPrompt.length).toBeGreaterThan(10);
  });
});
