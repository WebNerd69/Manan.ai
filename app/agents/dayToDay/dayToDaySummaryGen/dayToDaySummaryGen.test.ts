import { describe, expect, it } from "vitest";
import { formatDayToDaySummary } from "./dayToDaySummaryGen.agent";
import { dayToDaySummaryGenPrompt } from "./dayToDaySummaryGen.prompt";
import { DayToDaySummarySchema } from "./dayToDaySummaryGen.schema";

describe("dayToDaySummaryGenAgent", () => {
  it("validates and renders the required narrative headings", () => {
    const summary = DayToDaySummarySchema.parse({ whatHappened: "A visit took place.", whatWasDecidedOrAdvised: "Not mentioned", whatHappensNext: "Call tomorrow." });
    expect(formatDayToDaySummary(summary)).toContain("## What was decided or advised\nNot mentioned");
    expect(formatDayToDaySummary(summary)).toContain("## What happens next\nCall tomorrow.");
  });
  it("requires short transcript-grounded sections in the requested language", () => {
    expect(dayToDaySummaryGenPrompt).toContain("6–10 concise sentences");
    expect(dayToDaySummaryGenPrompt).toContain("output language");
    expect(dayToDaySummaryGenPrompt).toContain("second person");
    expect(dayToDaySummaryGenPrompt).toContain("what the doctor or pharmacist advised");
    expect(() => DayToDaySummarySchema.parse({ whatHappened: "", whatWasDecidedOrAdvised: "ok", whatHappensNext: "ok" })).toThrow();
  });
});
