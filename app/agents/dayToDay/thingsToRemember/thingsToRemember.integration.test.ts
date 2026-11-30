import { readFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/repositories/outputs.repository", () => ({ saveAgentOutput: vi.fn().mockResolvedValue(undefined) }));
import { runDayToDaySummaryGen } from "@/agents/dayToDay/dayToDaySummaryGen/dayToDaySummaryGen.agent";
import { runMedicineResearch } from "@/agents/dayToDay/medicineResearch/medicineResearch.agent";
import { runThingsToRemember } from "./thingsToRemember.agent";
import type { MainStateType } from "@/graphs/state";

const enabled = process.env.RUN_DAY_TO_DAY_INTEGRATION === "1";
describe.skipIf(!enabled)("Day-to-Day Gemini and Tavily integration", () => {
  it("runs the narrative summary and medical verification against real services", async () => {
    if (!process.env.GEMINI_API_KEY || !process.env.TAVILY_API_KEY) throw new Error("Set GEMINI_API_KEY and TAVILY_API_KEY to run this integration test.");
    const transcript = (await readFile(new URL("../../../tests/fixtures/transcripts/doctors-appointment-five-medicines.txt", import.meta.url), "utf8")).trim();
    const candidates = [
      { nameAsHeard: "amoxicillin", sourceQuote: "The doctor mentioned amoxicillin, pantoprazole, \"citrizine\", metformin, and warfarin", timingFromConversation: "after food for seven days" },
      { nameAsHeard: "pantoprazole", sourceQuote: "The doctor mentioned amoxicillin, pantoprazole, \"citrizine\", metformin, and warfarin", timingFromConversation: "30 minutes before breakfast" },
      { nameAsHeard: "citrizine", sourceQuote: "The doctor mentioned amoxicillin, pantoprazole, \"citrizine\", metformin, and warfarin", timingFromConversation: "10 mg at night" },
      { nameAsHeard: "metformin", sourceQuote: "The doctor mentioned amoxicillin, pantoprazole, \"citrizine\", metformin, and warfarin", timingFromConversation: "with meals" },
      { nameAsHeard: "warfarin", sourceQuote: "Warfarin was mentioned by name but no dose or timing was given", timingFromConversation: "Not mentioned" },
    ];
    const state = {
      userId: "integration-test", conversationId: `integration-${crypto.randomUUID()}`, runId: crypto.randomUUID(), category: "dayToDay", subCategory: "doctorsAppointment", outputLanguage: "English", retryCount: {}, managerFeedback: {},
      transcript: { text: transcript, language: "en", segments: [], quality: { wordCount: transcript.split(/\s+/u).length, lowConfidenceSpans: [], detectedLanguages: ["en"], noiseSuspected: false } },
      flags: [], retrievedContext: [], agentOutputs: {
        noteTakerAgent: { nodeId: "noteTakerAgent", title: "Medicine notes", markdown: "five medicines", structured: { medicines: candidates, prescribedTests: [] }, language: "English", flags: [], sources: [], attempt: 1 },
        medicineResearchAgent: { nodeId: "medicineResearchAgent", title: "Medicine research", markdown: "Targeted source checks follow.", language: "English", flags: [], sources: [], attempt: 1 },
      },
    } as unknown as MainStateType;
    const [summary, research] = await Promise.all([runDayToDaySummaryGen(state), runMedicineResearch(state)]);
    const withResearch = { ...state, agentOutputs: { ...state.agentOutputs, ...research.agentOutputs } } as MainStateType;
    const remember = await runThingsToRemember(withResearch);
    const output = remember.agentOutputs?.thingsToRememberAgent;
    expect(summary.agentOutputs?.dayToDaySummaryGenAgent?.markdown).toContain("## What happens next");
    expect(summary.agentOutputs?.dayToDaySummaryGenAgent?.markdown).toMatch(/you|your/iu);
    const medicineInfo = (research.agentOutputs?.medicineResearchAgent?.structured as { medicines: Array<{ nameAsHeard: string; verified: boolean; resolvedName?: string; sources: Array<{ url: string }> }> }).medicines;
    expect(medicineInfo).toHaveLength(5);
    expect(medicineInfo.find((medicine) => medicine.nameAsHeard === "warfarin")?.verified).toBe(true);
    expect(medicineInfo.find((medicine) => medicine.nameAsHeard === "citrizine")?.resolvedName?.toLocaleLowerCase()).toBe("cetirizine");
    expect(output?.markdown).toContain("Confirm with your doctor or pharmacist.");
    for (const medicine of (output?.structured as { medicines: Array<{ verified: boolean; sources: Array<{ url: string }>; commonSideEffects: string[]; seriousSideEffects: string[] }> }).medicines) {
      if (medicine.verified) expect(medicine.sources.length).toBeGreaterThan(0);
      else expect(medicine.commonSideEffects.length + medicine.seriousSideEffects.length).toBe(0);
    }
  }, 120_000);
});
