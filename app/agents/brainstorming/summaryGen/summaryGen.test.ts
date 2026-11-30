import { describe, expect, it } from "vitest";
import { SummaryGenStructuredSchema } from "./summaryGen.schema";
import { renderSummaryGenMarkdown } from "./summaryGen.agent";

describe("summaryGenAgent", () => {
  it("validates and labels suggested alternatives separately from transcript discussion", () => {
    const value = SummaryGenStructuredSchema.parse({
      coreIdea: { text: "Build a live transcriber", sourceQuote: "I want to build a live transcriber." },
      ideasDiscussed: [], decisionsMade: [], problemsAndChallenges: [], technologiesMentioned: [], questionsAndUnresolvedThoughts: [],
      personalisedSummary: { text: "Not mentioned", sourceQuote: "" }, alternateApproachesDiscussed: [],
      alternateApproachesSuggested: [{ idea: "Sell transcripts to universities", difference: "Institution contracts", tradeoffs: "Slower sales", whenBetter: "When institutions pay", firstStep: "Interview one university", origin: "suggested", ungrounded: true, sourceUrls: [] }],
      researchTrace: { queries: [], urlsExtracted: [], urlsVerified: [], droppedClaims: 0 }, flags: [],
    });
    const markdown = renderSummaryGenMarkdown(value);
    expect(markdown).toContain("Alternate approaches discussed");
    expect(markdown).toContain("Alternate approaches you could explore");
    expect(markdown).toContain("AI-suggested");
    expect(markdown).toContain("Idea");
  });
});
