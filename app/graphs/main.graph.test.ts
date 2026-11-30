import { describe, expect, it } from "vitest";
import { brainstormingResearchIssues, createMainGraph, getDayToDayBranchTargets } from "./main.graph";
import { nodeNames } from "./nodeNames";
import type { MainStateType } from "./state";

describe("Day-to-Day graph extension", () => {
  it("keeps 47 registered nodes and routes each subcategory to the intended parallel starts", () => {
    expect(nodeNames).toHaveLength(47);
    expect(getDayToDayBranchTargets("doctorsAppointment")).toEqual(["summarizerAgent", "noteTakerAgent", "dayToDaySummaryGenAgent"]);
    expect(getDayToDayBranchTargets("medicalShop")).toEqual(["noteTakerAgent", "dayToDaySummaryGenAgent"]);
    expect(getDayToDayBranchTargets("economic")).toEqual(["listMakerAgent", "thingsToRememberAgent", "dayToDaySummaryGenAgent"]);
  });
  it("compiles the existing graph with its two added nodes", async () => {
    await expect(createMainGraph()).resolves.toBeDefined();
  });
});

describe("Brainstorming research manager rubric", () => {
  it("rejects missing research branches with actionable feedback", () => {
    const state = { agentOutputs: {}, transcript: { text: "I want to make an AI voice transcriber." } } as MainStateType;
    const issues = brainstormingResearchIssues(state);
    expect(issues.map((issue) => issue.nodeId)).toEqual(expect.arrayContaining(["summaryGenAgent", "similarProductsResearcherAgent", "brainstormingTechResearcherAgent", "suggestionAgent"]));
    expect(issues.every((issue) => issue.problem.length > 10)).toBe(true);
  });
});
