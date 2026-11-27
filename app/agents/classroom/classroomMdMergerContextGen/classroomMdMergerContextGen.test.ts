import { describe, expect, it } from "vitest";
import { classroomMdMergerContextGenPrompt } from "./classroomMdMergerContextGen.prompt";

describe("classroomMdMergerContextGenAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(classroomMdMergerContextGenPrompt.length).toBeGreaterThan(10);
  });
});
