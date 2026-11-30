import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { z } from "zod";
import { AgentOutputSchema, type AgentNodeResult, type MainStateType } from "@/graphs/state";
import { invokeModelWithFallback } from "@/setups/llm/gemini.setup";
import { saveAgentOutput } from "@/repositories/outputs.repository";
import { createResearchSession, enforceClaimEvidence, type IdeaProfile } from "@/services/webSearch/brainstormingResearch.service";
import { IdeaProfileSchema } from "../similarProductsResearcher/similarProductsResearcher.schema";
import { SummaryGenStructuredSchema, type SummaryGenStructured } from "./summaryGen.schema";
import { summaryGenPrompt } from "./summaryGen.prompt";
import { isConfigured } from "@/app/config/features.config";

const SummaryGenModelSchema = SummaryGenStructuredSchema.extend({
    alternateApproachesSuggested: z.array(z.object({
        idea: z.string(), difference: z.string(), tradeoffs: z.string(), whenBetter: z.string(), firstStep: z.string(),
        origin: z.enum(["suggested"]), ungrounded: z.boolean(), sourceUrls: z.array(z.string()),
    })),
    researchTrace: z.object({ queries: z.array(z.object({ q: z.string(), resultCount: z.number().int().nonnegative(), ms: z.number().nonnegative() })), urlsExtracted: z.array(z.string()), urlsVerified: z.array(z.string()), droppedClaims: z.number().int().nonnegative() }),
});

async function inferProfile(state: MainStateType): Promise<IdeaProfile> {
    return invokeModelWithFallback("fast", async (model) => model.withStructuredOutput(IdeaProfileSchema).invoke([
        new SystemMessage("Create an idea profile for query planning using only the transcript. Do not suggest products or technologies."),
        new HumanMessage(JSON.stringify({ transcript: state.transcript.text, outputLanguage: state.outputLanguage })),
    ]));
}
const validTranscriptFact = (fact: { text: string; sourceQuote: string }, transcript: string) => Boolean(fact.text.trim() && fact.sourceQuote.trim() && transcript.includes(fact.sourceQuote));

export function renderSummaryGenMarkdown(value: SummaryGenStructured): string {
    const lines = ["# Brainstorming summary", "", "## Core idea and overview", value.coreIdea.text || "Not mentioned"];
    const section = (title: string, items: Array<{ text: string }>) => lines.push("", `## ${title}`, ...(items.length ? items.map((item) => `- ${item.text}`) : ["Not mentioned"]));
    section("Ideas discussed", value.ideasDiscussed); section("Decisions made", value.decisionsMade); section("Problems and challenges identified", value.problemsAndChallenges); section("Technologies", value.technologiesMentioned);
    section("Questions and unresolved thoughts", value.questionsAndUnresolvedThoughts);
    lines.push("", "## Personalised summary", value.personalisedSummary.text || "Not mentioned", "", "## Alternate approaches explored", "", "### Alternate approaches discussed", ...(value.alternateApproachesDiscussed.length ? value.alternateApproachesDiscussed.map((item) => `- ${item.text}`) : ["- Not mentioned"]), "", "### Alternate approaches you could explore");
    if (!value.alternateApproachesSuggested.length) lines.push("No grounded or clearly labelled alternatives could be generated.");
    for (const approach of value.alternateApproachesSuggested) {
        lines.push(`- **${approach.idea}** · AI-suggested${approach.ungrounded ? " · Idea" : ` · ${approach.sourceUrls.map((url, index) => `[Source ${index + 1}](${url})`).join(" ")}`}`, `  - How it differs: ${approach.difference}`, `  - Trade-offs: ${approach.tradeoffs}`, `  - Better when: ${approach.whenBetter}`, `  - First step: ${approach.firstStep}`);
    }
    if (value.researchTrace.queries.length) lines.push("", "<details><summary>Research details</summary>", "", "Searches run:", ...value.researchTrace.queries.map((query) => `- ${query.q} (${query.resultCount} results)`), "", "</details>");
    return lines.join("\n");
}

export async function runSummaryGen(state: MainStateType): Promise<AgentNodeResult> {
    const session = createResearchSession({ runId: state.runId, node: "summaryGenAgent" });
    const profile = await inferProfile(state);
    const queries = session.planQueries(profile, (state.retryCount.brainstorming ?? 0) + 1, { mode: "approaches", feedback: state.managerFeedback.brainstorming, maxQueries: 3 });
    const results = await session.searchMany(queries, { maxResults: 5, timeRange: "year" });
    const pages = results.slice(0, 8).map(({ title, url, content }) => ({ title, url, content: content.slice(0, 2_000) }));
    const extracted = await session.extract(pages.map((page) => page.url), `Alternative ways to build ${profile.coreIdea}`);
    const verified = await session.verifyUrls(pages.map((page) => page.url), `Verify sources about alternative approaches to ${profile.coreIdea}`);
    const sources = extracted.filter((item) => verified.has(item.url)).map((item) => ({ url: item.url, text: (item.raw_content || item.content).slice(0, 4_000) }));
    const allowed = new Set(sources.map((source) => source.url));
    const result = await invokeModelWithFallback("smart", async (model) => model.withStructuredOutput(SummaryGenModelSchema).invoke([
        new SystemMessage(`${summaryGenPrompt}\nThe transcript-only sections must include exact sourceQuote spans from the transcript, and each fact will be discarded unless that quote is present verbatim. The 'Alternate approaches discussed' section is transcript-only. The AI-suggested approaches are proposals; give 3–5 genuinely different approaches to the same problem, varying architecture, scope, platform, business model or user segment. State difference, trade-offs, when better, and first step. Set origin='suggested'. Cite only the supplied retrieved source URLs; set ungrounded=true when there is no source. Keep the suggestion agent's competitive positioning role distinct. Write in ${state.outputLanguage}.`),
        new HumanMessage(JSON.stringify({ transcript: state.transcript.text, outputLanguage: state.outputLanguage, profile, sources, managerFeedback: state.managerFeedback.brainstorming })),
    ]));
    const transcriptSections = [result.ideasDiscussed, result.decisionsMade, result.problemsAndChallenges, result.technologiesMentioned, result.questionsAndUnresolvedThoughts, result.alternateApproachesDiscussed];
    let dropped = 0;
    for (const entries of transcriptSections) {
        const before = entries.length;
        for (let index = entries.length - 1; index >= 0; index -= 1) if (!validTranscriptFact(entries[index], state.transcript.text)) entries.splice(index, 1);
        dropped += before - entries.length;
    }
    const coreIdea = validTranscriptFact(result.coreIdea, state.transcript.text) ? result.coreIdea : { text: "Not mentioned", sourceQuote: "" };
    const personalisedSummary = validTranscriptFact(result.personalisedSummary, state.transcript.text) ? result.personalisedSummary : { text: "Not mentioned", sourceQuote: "" };
    if (coreIdea.text === "Not mentioned") dropped += 1;
    if (personalisedSummary.text === "Not mentioned") dropped += 1;
    const alternateApproachesSuggested = result.alternateApproachesSuggested.map((approach) => {
        const sourceUrls = [...new Set(approach.sourceUrls.filter((url) => allowed.has(url)))];
        if (approach.sourceUrls.length && !sourceUrls.length) dropped += 1;
        return { ...approach, sourceUrls, ungrounded: sourceUrls.length === 0, origin: "suggested" as const };
    });
    session.dropClaims(dropped);
    const structured = SummaryGenStructuredSchema.parse({ ...result, coreIdea, personalisedSummary, alternateApproachesSuggested, researchTrace: session.snapshot(), flags: sources.length ? [] : ["limited_results"] });
    const markdown = renderSummaryGenMarkdown(structured);
    const tavilyMissing = !isConfigured("tavily");
    const output = AgentOutputSchema.parse({ nodeId: "summaryGenAgent", title: "Summary", markdown, structured, language: state.outputLanguage, flags: structured.flags.map((type) => ({ type: "research_unavailable", text: tavilyMissing ? "Tavily API key not set" : "Alternate approach research was limited", reason: tavilyMissing ? "Tavily API key not set; external research is unavailable." : type })), sources: [...allowed], attempt: (state.retryCount.brainstorming ?? 0) + 1 });
    await saveAgentOutput({ userId: state.userId, conversationId: state.conversationId, runId: state.runId, category: "brainstorming", output });
    return { agentOutputs: { summaryGenAgent: output } };
}
