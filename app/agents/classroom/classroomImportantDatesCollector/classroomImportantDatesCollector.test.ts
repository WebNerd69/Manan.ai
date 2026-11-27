import { describe, expect, it } from "vitest";
import { classroomImportantDatesCollectorPrompt } from "./classroomImportantDatesCollector.prompt";

describe("classroomImportantDatesCollectorAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(classroomImportantDatesCollectorPrompt.length).toBeGreaterThan(10);
  });
});
