import { readFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import type { MainStateType } from "@/graphs/state";

vi.mock("@/repositories/outputs.repository", () => ({ saveAgentOutput: vi.fn().mockResolvedValue(undefined) }));
import { runSimilarProductsResearcher } from "@/agents/brainstorming/similarProductsResearcher/similarProductsResearcher.agent";
import { runBrainstormingTechResearcher } from "@/agents/brainstorming/brainstormingTechResearcher/brainstormingTechResearcher.agent";
import { runSummaryGen } from "@/agents/brainstorming/summaryGen/summaryGen.agent";
import { runSuggestion } from "@/agents/brainstorming/suggestion/suggestion.agent";

const enabled = process.env.RUN_BRAINSTORMING_INTEGRATION === "1";
describe.skipIf(!enabled)("Brainstorming Gemini and Tavily integration", () => {
  it("researches competitors, technologies and alternative approaches from the voice-transcriber fixture", async () => {
    if (!process.env.GEMINI_API_KEY || !process.env.TAVILY_API_KEY) throw new Error("Set GEMINI_API_KEY and TAVILY_API_KEY to run this integration test.");
    const transcript = (await readFile(new URL("../fixtures/transcripts/brainstorming-voice-transcriber.txt", import.meta.url), "utf8")).trim();
    const state = {
      userId: "brainstorming-integration", conversationId: `brainstorming-${crypto.randomUUID()}`, runId: crypto.randomUUID(), category: "brainstorming", outputLanguage: "English", retryCount: {}, managerFeedback: {},
      transcript: { text: transcript, segments: [], language: "en", quality: { wordCount: transcript.split(/\s+/u).length, lowConfidenceSpans: [], detectedLanguages: ["en"], noiseSuspected: false } },
      flags: [], retrievedContext: [], agentOutputs: {},
    } as unknown as MainStateType;
    const [products, technology, summary] = await Promise.all([runSimilarProductsResearcher(state), runBrainstormingTechResearcher(state), runSummaryGen(state)]);
    const afterResearch = { ...state, agentOutputs: { ...products.agentOutputs, ...technology.agentOutputs, ...summary.agentOutputs } } as MainStateType;
    const positioning = await runSuggestion(afterResearch);
    const productOutput = products.agentOutputs?.similarProductsResearcherAgent;
    const techOutput = technology.agentOutputs?.brainstormingTechResearcherAgent;
    const summaryOutput = summary.agentOutputs?.summaryGenAgent;
    expect(productOutput?.sources.length).toBeGreaterThan(0);
    expect((productOutput?.structured as { researchTrace: { queries: unknown[]; urlsExtracted: string[] } }).researchTrace.queries.length).toBeGreaterThanOrEqual(3);
    expect((techOutput?.structured as { areas: Array<{ options: unknown[] }> }).areas.length).toBeGreaterThan(0);
    expect((summaryOutput?.structured as { alternateApproachesSuggested: unknown[] }).alternateApproachesSuggested.length).toBeGreaterThanOrEqual(3);
    expect(positioning.agentOutputs?.suggestionAgent?.sources.length).toBeGreaterThan(0);
  }, 240_000);
});
