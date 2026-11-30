import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/setups/webSearch/tavily.setup", () => ({ searchTavily: vi.fn() }));
vi.mock("@/setups/llm/gemini.setup", () => ({ invokeModelWithFallback: vi.fn(async (_tier: string, callback: (model: unknown) => unknown) => callback({ withStructuredOutput: () => ({ invoke: async () => ({ resolved: true, confidence: "high", resolvedName: "Cetirizine", whatUsedFor: "Allergy symptoms", drugClass: "Antihistamine" }) }) })) }));
vi.mock("@/config/env.config", () => ({ getEnv: () => ({ MEDICAL_SOURCE_DOMAINS: "nhs.uk", MAX_MEDICINES_RESEARCHED: 8 }) }));
vi.mock("@/repositories/outputs.repository", () => ({ saveAgentOutput: vi.fn().mockResolvedValue(undefined) }));
import { searchTavily } from "@/setups/webSearch/tavily.setup";
import { medicineResearchPrompt } from "./medicineResearch.prompt";
import { runMedicineResearch } from "./medicineResearch.agent";
import type { MainStateType } from "@/graphs/state";

describe("medicineResearchAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(medicineResearchPrompt.length).toBeGreaterThan(10);
  });
  const state = () => ({ userId: "u", conversationId: "c", runId: "r", category: "dayToDay", subCategory: "doctorsAppointment", outputLanguage: "English", retryCount: {}, managerFeedback: {}, transcript: { text: "Take citrizine tonight", segments: [], quality: { wordCount: 3, lowConfidenceSpans: [], detectedLanguages: ["en"], noiseSuspected: false } }, flags: [], retrievedContext: [], agentOutputs: { noteTakerAgent: { nodeId: "noteTakerAgent", title: "Notes", markdown: "", structured: { medicines: [{ nameAsHeard: "citrizine", sourceQuote: "citrizine", timingFromConversation: "tonight" }], prescribedTests: [] }, language: "English", flags: [], sources: [], attempt: 1 } } } as unknown as MainStateType);
  beforeEach(() => vi.mocked(searchTavily).mockReset());
  it("resolves a misspelled name from retrieved allowlisted sources", async () => {
    vi.mocked(searchTavily).mockResolvedValue([{ title: "NHS cetirizine", url: "https://www.nhs.uk/medicines/cetirizine/", content: "Cetirizine is an antihistamine used for allergy symptoms." }]);
    const result = await runMedicineResearch(state());
    const medicine = (result.agentOutputs?.medicineResearchAgent?.structured as { medicines: Array<{ resolvedName?: string; sources: unknown[] }> }).medicines[0];
    expect(medicine.resolvedName).toBe("Cetirizine");
    expect(medicine.sources).toHaveLength(1);
  });
  it("shows a visible unavailable message when no Tavily results are returned", async () => {
    vi.mocked(searchTavily).mockResolvedValue([]);
    const result = await runMedicineResearch(state());
    expect(result.agentOutputs?.medicineResearchAgent?.markdown).toContain("Medicine information couldn't be loaded");
    expect(result.agentOutputs?.medicineResearchAgent?.flags).toEqual(expect.arrayContaining([expect.objectContaining({ type: "research_unavailable" })]));
  });
});
