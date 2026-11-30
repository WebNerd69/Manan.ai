import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { z } from "zod";
import { AgentOutputSchema, type AgentNodeResult, type MainStateType } from "@/graphs/state";
import { invokeModelWithFallback } from "@/setups/llm/gemini.setup";
import { searchTavily, type TavilyResult } from "@/setups/webSearch/tavily.setup";
import { getEnv } from "@/config/env.config";
import { saveAgentOutput } from "@/repositories/outputs.repository";
import { ThingsToRememberSchema, type RememberedMedicine, type ThingsToRemember } from "./thingsToRemember.schema";
import { thingsToRememberPrompt } from "./thingsToRemember.prompt";
import { isConfigured } from "@/app/config/features.config";

const QuoteFactSchema = z.object({ text: z.string(), sourceQuote: z.string() });
const ConversationFactsSchema = z.object({
  fromConversation: z.array(QuoteFactSchema),
  medicineTiming: z.array(z.object({ nameAsHeard: z.string(), text: z.string(), sourceQuote: z.string() })),
  generalNotes: z.array(QuoteFactSchema),
});
const SourcedClaimSchema = z.object({ text: z.string().trim().min(1), sourceUrl: z.string().url() });
const MedicalExtractionSchema = z.object({
  resolved: z.boolean(),
  confidence: z.enum(["high", "medium", "low"]),
  resolvedName: z.string().optional(),
  commonSideEffects: z.array(SourcedClaimSchema),
  seriousSideEffects: z.array(SourcedClaimSchema),
  whatMayHappenAfterUse: z.array(SourcedClaimSchema),
  precautions: z.array(SourcedClaimSchema),
  whenToContactDoctor: z.array(SourcedClaimSchema),
});
type Candidate = { nameAsHeard: string; sourceQuote: string; timingFromConversation?: string; resolvedName?: string };
const normalized = (value: string) => value.normalize("NFKC").toLocaleLowerCase().replace(/\s+/gu, " ").trim();
const quoteIsInTranscript = (transcript: string, quote: string) => Boolean(quote.trim()) && normalized(transcript).includes(normalized(quote));
function medicalDomains() {
  return getEnv().MEDICAL_SOURCE_DOMAINS.split(",").map((domain) => domain.trim().toLocaleLowerCase()).filter(Boolean);
}
export function variantForSubCategory(subCategory: MainStateType["subCategory"]): "medical" | "general" {
  return subCategory === "doctorsAppointment" || subCategory === "medicalShop" ? "medical" : "general";
}
function sourceAllowed(url: string, domains: string[]) {
  try { const parsed = new URL(url); return ["http:", "https:"].includes(parsed.protocol) && domains.some((domain) => parsed.hostname.toLocaleLowerCase() === domain || parsed.hostname.toLocaleLowerCase().endsWith(`.${domain}`)); }
  catch { return false; }
}
export function isLowConfidenceMedicine(candidate: Candidate, state: MainStateType) {
  const spans = [...(state.transcript.quality?.lowConfidenceSpans ?? []), ...state.transcript.segments.filter((segment) => (segment.confidence ?? 1) < 0.6).map((segment) => segment.text)];
  return spans.some((span) => { const low = normalized(span); return low && (low.includes(normalized(candidate.nameAsHeard)) || normalized(candidate.sourceQuote).includes(low) || low.includes(normalized(candidate.sourceQuote))); });
}
async function mapWithConcurrency<T, R>(values: T[], concurrency: number, fn: (value: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(values.length); let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, values.length || 1)) }, async () => {
    while (next < values.length) { const index = next++; results[index] = await fn(values[index]); }
  }));
  return results;
}
export async function extractConversationFacts(state: MainStateType) {
  const noteTaker = state.agentOutputs.noteTakerAgent?.structured ?? null;
  const medicineResearch = state.agentOutputs.medicineResearchAgent?.markdown ?? "Not mentioned";
  const result = await invokeModelWithFallback("smart", async (model) => model.withStructuredOutput(ConversationFactsSchema).invoke([
    new SystemMessage("Extract only explicit clinician/pharmacist instructions and medication timing from the transcript. For economic conversations extract explicit amounts, deadlines, who pays or owes, commitments, and follow-ups. Every returned sourceQuote must be an exact substring of the transcript. Do not use medical knowledge. Translate concise text into the requested output language, but preserve the source quote exactly."),
    new HumanMessage(JSON.stringify({ transcript: state.transcript.text, transcriptQuality: state.transcript.quality ?? null, transcriptFlags: state.flags, outputLanguage: state.outputLanguage, subCategory: state.subCategory, noteTaker, medicineResearch })),
  ]));
  const valid = (fact: z.infer<typeof QuoteFactSchema>) => quoteIsInTranscript(state.transcript.text, fact.sourceQuote);
  return {
    fromConversation: result.fromConversation.filter(valid).map((fact) => fact.text.trim()).filter(Boolean),
    generalNotes: result.generalNotes.filter(valid).map((fact) => fact.text.trim()).filter(Boolean),
    medicineTiming: result.medicineTiming.filter((fact) => quoteIsInTranscript(state.transcript.text, fact.sourceQuote)).map((fact) => ({ ...fact, text: fact.text.trim() })),
  };
}
function noteCandidates(state: MainStateType, facts: Awaited<ReturnType<typeof extractConversationFacts>>): Candidate[] {
  const structured = state.agentOutputs.noteTakerAgent?.structured;
  const candidates = z.object({ medicines: z.array(z.object({ nameAsHeard: z.string(), sourceQuote: z.string(), timingFromConversation: z.string().optional() })) }).safeParse(structured);
  if (!candidates.success) return [];
  const researched = z.object({ medicines: z.array(z.object({ nameAsHeard: z.string(), resolvedName: z.string().optional(), verified: z.boolean() })) }).safeParse(state.agentOutputs.medicineResearchAgent?.structured);
  const seen = new Set<string>();
  return candidates.data.medicines.flatMap((medicine) => {
    const key = normalized(medicine.nameAsHeard);
    if (!key || seen.has(key) || !quoteIsInTranscript(state.transcript.text, medicine.sourceQuote) || !normalized(medicine.sourceQuote).includes(key)) return [];
    seen.add(key);
    const timing = facts.medicineTiming.find((item) => normalized(item.nameAsHeard) === key);
    const resolution = researched.success ? researched.data.medicines.find((item) => normalized(item.nameAsHeard) === key && item.verified)?.resolvedName : undefined;
    return [{ nameAsHeard: medicine.nameAsHeard.trim(), sourceQuote: medicine.sourceQuote, ...(timing?.text ? { timingFromConversation: timing.text } : {}), ...(resolution ? { resolvedName: resolution } : {}) }];
  });
}
export function limitMedicines<T>(candidates: T[], maximum: number) {
  const cap = Math.max(0, maximum);
  return { research: candidates.slice(0, cap), remainder: candidates.slice(cap) };
}
export function filterSourcedClaims(claims: z.infer<typeof SourcedClaimSchema>[], allowedUrls: ReadonlySet<string>, domains: string[]) {
  return claims.filter((claim) => allowedUrls.has(claim.sourceUrl) && sourceAllowed(claim.sourceUrl, domains));
}
export function buildResearchedMedicine(candidate: Candidate, extraction: z.infer<typeof MedicalExtractionSchema>, sources: TavilyResult[], domains: string[]): RememberedMedicine {
  const permitted = new Map(sources.filter((source) => sourceAllowed(source.url, domains)).map((source) => [source.url, source]));
  const claims = (values: z.infer<typeof SourcedClaimSchema>[]) => filterSourcedClaims(values, new Set(permitted.keys()), domains).map((claim) => claim.text);
  const verified = extraction.resolved && extraction.confidence === "high" && Boolean(extraction.resolvedName?.trim());
  const collected = [extraction.commonSideEffects, extraction.seriousSideEffects, extraction.whatMayHappenAfterUse, extraction.precautions, extraction.whenToContactDoctor].flat().filter((claim) => permitted.has(claim.sourceUrl));
  const sourceUrls = [...new Set(collected.map((claim) => claim.sourceUrl))];
  return {
    nameAsHeard: candidate.nameAsHeard,
    ...(verified ? { resolvedName: extraction.resolvedName!.trim() } : {}),
    verified,
    ...(candidate.timingFromConversation ? { timingFromConversation: candidate.timingFromConversation } : {}),
    commonSideEffects: verified ? claims(extraction.commonSideEffects) : [],
    seriousSideEffects: verified ? claims(extraction.seriousSideEffects) : [],
    whatMayHappenAfterUse: verified ? claims(extraction.whatMayHappenAfterUse) : [],
    precautions: verified ? claims(extraction.precautions) : [],
    whenToContactDoctor: verified ? claims(extraction.whenToContactDoctor) : [],
    sources: verified ? sourceUrls.map((url) => ({ title: permitted.get(url)!.title, url })) : [],
    flags: verified ? [] : [{ type: "verify", text: candidate.nameAsHeard, reason: "Search results did not confidently resolve this medicine name." }],
  };
}
async function searchMedicine(candidate: Candidate, domains: string[]): Promise<TavilyResult[]> {
  const results = await searchTavily(`"${candidate.resolvedName ?? candidate.nameAsHeard}" ${candidate.nameAsHeard} medicine side effects precautions warning signs`, domains, { searchDepth: "advanced", maxResults: 8 });
  return results.filter((result) => sourceAllowed(result.url, domains)).slice(0, 6);
}
export async function researchedMedicine(candidate: Candidate, state: MainStateType, domains: string[]): Promise<{ medicine: RememberedMedicine; unavailable: boolean }> {
  if (isLowConfidenceMedicine(candidate, state)) {
    return { unavailable: false, medicine: { nameAsHeard: candidate.nameAsHeard, verified: false, ...(candidate.timingFromConversation ? { timingFromConversation: candidate.timingFromConversation } : {}), commonSideEffects: [], seriousSideEffects: [], whatMayHappenAfterUse: [], precautions: [], whenToContactDoctor: [], sources: [], flags: [{ type: "low_confidence", text: candidate.nameAsHeard, reason: "The transcript span for this medicine was low-confidence." }, { type: "verify", text: candidate.nameAsHeard, reason: "Check the medicine label or ask a pharmacist." }] } };
  }
  if (!candidate.resolvedName) {
    return { unavailable: false, medicine: { nameAsHeard: candidate.nameAsHeard, verified: false, ...(candidate.timingFromConversation ? { timingFromConversation: candidate.timingFromConversation } : {}), commonSideEffects: [], seriousSideEffects: [], whatMayHappenAfterUse: [], precautions: [], whenToContactDoctor: [], sources: [], flags: [{ type: "verify", text: candidate.nameAsHeard, reason: "No medicine name was confidently resolved from the medicine information search; no safety research was attempted." }] } };
  }
  let sources: TavilyResult[];
  try { sources = await searchMedicine(candidate, domains); }
  catch { sources = []; }
  if (!sources.length) {
    return { unavailable: true, medicine: { nameAsHeard: candidate.nameAsHeard, ...(candidate.resolvedName ? { resolvedName: candidate.resolvedName } : {}), verified: false, ...(candidate.timingFromConversation ? { timingFromConversation: candidate.timingFromConversation } : {}), commonSideEffects: [], seriousSideEffects: [], whatMayHappenAfterUse: [], precautions: [], whenToContactDoctor: [], sources: [], flags: [{ type: "research_unavailable", text: isConfigured("tavily") ? candidate.nameAsHeard : "Tavily API key not set", reason: isConfigured("tavily") ? "Medicine side-effect information couldn't be loaded." : "Tavily API key not set; medical research is unavailable." }, { type: "verify", text: candidate.nameAsHeard, reason: "The retrieved safety information is unavailable; confirm with a pharmacist." }] } };
  }
  let extraction: z.infer<typeof MedicalExtractionSchema>;
  try {
    extraction = await invokeModelWithFallback("smart", async (model) => model.withStructuredOutput(MedicalExtractionSchema).invoke([
      new SystemMessage("Use only these supplied allowlisted medical sources. Resolve the spoken brand to a generic name only when the pages identify the match clearly. If multiple medicines are plausible, set resolved=false, confidence=low, and return no claims. Every side effect, effect after use, precaution, and warning must name a sourceUrl copied exactly from the supplied pages. Add no claims from model memory. Phrase effects as possible, never guaranteed. Do not advise starting, stopping, skipping, or changing medicine or dose. Output in the requested language."),
      new HumanMessage(JSON.stringify({ nameAsHeard: candidate.nameAsHeard, outputLanguage: state.outputLanguage, sources: sources.map(({ title, url, content }) => ({ title, url, content })) })),
    ]));
  } catch {
    return { unavailable: true, medicine: { nameAsHeard: candidate.nameAsHeard, ...(candidate.resolvedName ? { resolvedName: candidate.resolvedName } : {}), verified: false, ...(candidate.timingFromConversation ? { timingFromConversation: candidate.timingFromConversation } : {}), commonSideEffects: [], seriousSideEffects: [], whatMayHappenAfterUse: [], precautions: [], whenToContactDoctor: [], sources: [], flags: [{ type: "research_unavailable", text: isConfigured("tavily") ? candidate.nameAsHeard : "Tavily API key not set", reason: isConfigured("tavily") ? "The retrieved sources could not be safely processed." : "Tavily API key not set; medical research is unavailable." }, { type: "verify", text: candidate.nameAsHeard, reason: "Check the medicine label or ask a pharmacist." }] } };
  }
  return { medicine: buildResearchedMedicine(candidate, extraction, sources, domains), unavailable: false };
}
function renderMarkdown(value: ThingsToRemember) {
  const lines = ["# Things to Remember", "", "## From your conversation", ...(value.fromConversation.length ? value.fromConversation.map((line) => `- ${line}`) : ["Not mentioned"])];
  if (value.variant === "medical") {
    for (const medicine of value.medicines) {
      lines.push("", `## ${medicine.nameAsHeard}${medicine.resolvedName ? ` → ${medicine.resolvedName}` : ""}`);
      if (!medicine.verified) { lines.push(`Couldn't confirm the medicine name '${medicine.nameAsHeard}'. Please check the label or ask your pharmacist.`); continue; }
      if (medicine.timingFromConversation) lines.push(`- Timing from your conversation: ${medicine.timingFromConversation}`);
      const add = (heading: string, entries: string[]) => lines.push("", `### ${heading}`, ...(entries.length ? entries.map((entry) => `- ${entry}`) : ["Not mentioned"]));
      add("Common side effects", medicine.commonSideEffects); add("Serious side effects and warning signs", medicine.seriousSideEffects); add("What may happen after taking it", medicine.whatMayHappenAfterUse); add("Precautions", medicine.precautions); add("When to contact your doctor", medicine.whenToContactDoctor);
      lines.push("", "### Sources", ...medicine.sources.map((source) => `- [${source.title}](${source.url})`));
    }
    if (value.notResearched.length) lines.push("", "## Not researched", ...value.notResearched.map((name) => `- ${name} — Not researched. Ask your pharmacist.`));
  } else {
    lines.push("", "## Amounts, deadlines, commitments, and follow-up", ...(value.generalNotes.length ? value.generalNotes.map((note) => `- ${note}`) : ["Not mentioned"]));
  }
  lines.push("", value.disclaimer);
  return lines.join("\n");
}
export { renderMarkdown as renderThingsToRememberMarkdown };
export async function runThingsToRemember(state: MainStateType): Promise<AgentNodeResult> {
  const medical = state.subCategory === "doctorsAppointment" || state.subCategory === "medicalShop";
  const facts = await extractConversationFacts(state);
  let medicines: RememberedMedicine[] = [], notResearched: string[] = [], unavailable = false;
  if (medical) {
    const candidates = noteCandidates(state, facts), { research: toResearch, remainder } = limitMedicines(candidates, getEnv().MAX_MEDICINES_RESEARCHED);
    notResearched = remainder.map((candidate) => candidate.nameAsHeard);
    const domains = medicalDomains();
    const results = await mapWithConcurrency(toResearch, 2, (candidate) => researchedMedicine(candidate, state, domains));
    medicines = results.map((result) => result.medicine); unavailable = results.some((result) => result.unavailable);
  }
  const candidateCount = medicines.length + notResearched.length;
  const flags = [
    ...medicines.flatMap((medicine) => medicine.flags),
    ...(notResearched.length ? [{ type: "research_unavailable" as const, text: `${notResearched.length} medicine(s) not researched`, reason: "The configured medicine research limit was reached." }] : []),
    ...(!facts.fromConversation.length && !candidateCount && medical ? [{ type: "not_mentioned" as const, text: "No clinician instructions or medicines identified", reason: "Not mentioned in the transcript." }] : []),
    ...(unavailable ? [{ type: "research_unavailable" as const, text: isConfigured("tavily") ? "Some medicine research was unavailable" : "Tavily API key not set", reason: isConfigured("tavily") ? "Tavily results were unavailable for one or more medicines." : "Tavily API key not set; medical research is unavailable." }] : []),
  ];
  const structured = ThingsToRememberSchema.parse({
    variant: variantForSubCategory(state.subCategory),
    highlighted: medical && (facts.fromConversation.length > 0 || candidateCount > 0),
    fromConversation: facts.fromConversation,
    medicines,
    notResearched,
    generalNotes: medical ? [] : facts.generalNotes,
    disclaimer: "Confirm with your doctor or pharmacist.",
    flags,
  });
  const output = AgentOutputSchema.parse({ nodeId: "thingsToRememberAgent", title: "Things to remember", markdown: renderMarkdown(structured), structured, language: state.outputLanguage, flags, sources: medicines.flatMap((medicine) => medicine.sources.map((source) => source.url)), attempt: (state.retryCount.dayToDay ?? 0) + 1 });
  await saveAgentOutput({ userId: state.userId, conversationId: state.conversationId, runId: state.runId, category: "dayToDay", output });
  return { agentOutputs: { thingsToRememberAgent: output } };
}
