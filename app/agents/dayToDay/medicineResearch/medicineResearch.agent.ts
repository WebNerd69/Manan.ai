import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { z } from "zod";
import { getEnv } from "@/config/env.config";
import { invokeModelWithFallback } from "@/setups/llm/gemini.setup";
import { searchTavily, type TavilyResult } from "@/setups/webSearch/tavily.setup";
import { AgentOutputSchema, type AgentNodeResult, type MainStateType } from "@/graphs/state";
import { saveAgentOutput } from "@/repositories/outputs.repository";
import { MedicineResearchSchema, type MedicineInformation } from "./medicineResearch.schema";
import { isConfigured } from "@/app/config/features.config";

const CandidateSchema = z.object({ medicines: z.array(z.object({ nameAsHeard: z.string(), sourceQuote: z.string(), timingFromConversation: z.string().optional() })) });
const ExtractionSchema = z.object({ resolved: z.boolean(), confidence: z.enum(["high", "medium", "low"]), resolvedName: z.string().optional(), whatUsedFor: z.string().optional(), drugClass: z.string().optional() });
const norm = (text: string) => text.normalize("NFKC").toLocaleLowerCase().replace(/\s+/gu, " ").trim();
const quotePresent = (transcript: string, quote: string) => Boolean(quote.trim()) && norm(transcript).includes(norm(quote));
function allowed(url: string, domains: string[]) {
  try { const parsed = new URL(url); return ["http:", "https:"].includes(parsed.protocol) && domains.some((d) => parsed.hostname === d || parsed.hostname.endsWith(`.${d}`)); } catch { return false; }
}
function lowConfidence(name: string, state: MainStateType) {
  const spans = [...(state.transcript.quality?.lowConfidenceSpans ?? []), ...state.transcript.segments.filter((s) => (s.confidence ?? 1) < 0.6).map((s) => s.text)];
  return spans.some((span) => norm(span).includes(norm(name)) || norm(name).includes(norm(span)));
}
function noteCandidates(state: MainStateType) {
  const parsed = CandidateSchema.safeParse(state.agentOutputs.noteTakerAgent?.structured);
  if (!parsed.success) return [];
  const seen = new Set<string>();
  return parsed.data.medicines.filter((m) => {
    const key = norm(m.nameAsHeard);
    if (!key || seen.has(key) || !quotePresent(state.transcript.text, m.sourceQuote) || !norm(m.sourceQuote).includes(key)) return false;
    seen.add(key); return true;
  });
}
async function oneMedicine(m: z.infer<typeof CandidateSchema>["medicines"][number], state: MainStateType, domains: string[]): Promise<{ value: MedicineInformation; unavailable: boolean }> {
  const timing = m.timingFromConversation?.trim() || "Not mentioned";
  if (lowConfidence(m.nameAsHeard, state)) return { unavailable: false, value: { nameAsHeard: m.nameAsHeard, verified: false, doseAndTiming: timing, sources: [], flags: [{ type: "low_confidence", text: m.nameAsHeard, reason: "The medicine name is in a low-confidence transcript span." }, { type: "verify", text: m.nameAsHeard, reason: "Please check the label or ask your pharmacist." }] } };
  let results: TavilyResult[];
  try { results = await searchTavily(`${m.nameAsHeard} medicine what is it used for generic name drug class`, domains, { searchDepth: "advanced", maxResults: 8 }); }
  catch { results = []; }
  results = results.filter((r) => allowed(r.url, domains));
  if (!results.length) return { unavailable: true, value: { nameAsHeard: m.nameAsHeard, verified: false, doseAndTiming: timing, sources: [], flags: [{ type: "research_unavailable", text: isConfigured("tavily") ? m.nameAsHeard : "Tavily API key not set", reason: isConfigured("tavily") ? "Medicine information couldn't be loaded." : "Tavily API key not set; medicine research is unavailable." }, { type: "verify", text: m.nameAsHeard, reason: "The medicine could not be confirmed from retrieved sources." }] } };
  try {
    const extraction = await invokeModelWithFallback("smart", async (model) => model.withStructuredOutput(ExtractionSchema).invoke([
      new SystemMessage("Resolve the medicine name only when these retrieved medical pages clearly identify the spelling or brand-to-generic match. State what it is used for and its drug class only when explicitly supported by the pages. If ambiguous, resolved=false and provide no resolvedName, use, or class. Never use model memory. Keep the answer plain and in the requested output language."),
      new HumanMessage(JSON.stringify({ nameAsHeard: m.nameAsHeard, outputLanguage: state.outputLanguage, sources: results.map(({ title, url, content }) => ({ title, url, content })) })),
    ]));
    const verified = extraction.resolved && extraction.confidence === "high" && Boolean(extraction.resolvedName?.trim());
    return { unavailable: false, value: { nameAsHeard: m.nameAsHeard, ...(verified ? { resolvedName: extraction.resolvedName!.trim(), whatUsedFor: extraction.whatUsedFor?.trim(), drugClass: extraction.drugClass?.trim() } : {}), verified, doseAndTiming: timing, sources: verified ? results.slice(0, 6).map(({ title, url }) => ({ title, url })) : [], flags: verified ? [] : [{ type: "verify", text: m.nameAsHeard, reason: "Couldn't confirm this medicine name from the retrieved sources." }] } };
  } catch {
    return { unavailable: true, value: { nameAsHeard: m.nameAsHeard, verified: false, doseAndTiming: timing, sources: [], flags: [{ type: "research_unavailable", text: isConfigured("tavily") ? m.nameAsHeard : "Tavily API key not set", reason: isConfigured("tavily") ? "Medicine information couldn't be loaded." : "Tavily API key not set; medicine research is unavailable." }] } };
  }
}
export function renderMedicineResearch(value: z.infer<typeof MedicineResearchSchema>) {
  const lines = ["# Medicine information"];
  for (const medicine of value.medicines) {
    const unavailable = medicine.flags.some((flag) => flag.type === "research_unavailable");
    lines.push("", `## ${medicine.nameAsHeard}${medicine.resolvedName ? ` → ${medicine.resolvedName}` : ""}`, `- What it's used for: ${medicine.whatUsedFor ?? (medicine.verified ? "Not mentioned" : "Couldn't confirm the medicine name '" + medicine.nameAsHeard + "'. Please check the label or ask your pharmacist.")}`, `- Drug class: ${medicine.drugClass ?? "Not mentioned"}`, `- Dose and timing from your conversation: ${medicine.doseAndTiming}`, "- Sources:", ...(medicine.sources.length ? medicine.sources.map((s) => `  - [${s.title}](${s.url})`) : [unavailable ? "  - Medicine information couldn't be loaded" : "  - No confirmed source for this medicine name"]));
  }
  if (!value.medicines.length) lines.push("", "No medicines were identified in the conversation.");
  lines.push("", "Confirm with your doctor or pharmacist.");
  return lines.join("\n");
}
export async function runMedicineResearch(state: MainStateType): Promise<AgentNodeResult> {
  const domains = getEnv().MEDICAL_SOURCE_DOMAINS.split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);
  const candidates = noteCandidates(state).slice(0, Math.min(8, getEnv().MAX_MEDICINES_RESEARCHED));
  const values: MedicineInformation[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(2, candidates.length) }, async () => { while (next < candidates.length) { const index = next++; values[index] = (await oneMedicine(candidates[index], state, domains)).value; } }));
  const flags = values.flatMap((m) => m.flags);
  const structured = MedicineResearchSchema.parse({ medicines: values, flags });
  const output = AgentOutputSchema.parse({ nodeId: "medicineResearchAgent", title: "Medicine info", markdown: renderMedicineResearch(structured), structured, language: state.outputLanguage, flags, sources: values.flatMap((m) => m.sources.map((s) => s.url)), attempt: (state.retryCount.dayToDay ?? 0) + 1 });
  await saveAgentOutput({ userId: state.userId, conversationId: state.conversationId, runId: state.runId, category: "dayToDay", output });
  return { agentOutputs: { medicineResearchAgent: output } };
}
