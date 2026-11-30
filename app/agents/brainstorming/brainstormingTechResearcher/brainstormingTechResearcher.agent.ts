import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { z } from "zod";
import { AgentOutputSchema, type AgentNodeResult, type MainStateType } from "@/graphs/state";
import { invokeModelWithFallback } from "@/setups/llm/gemini.setup";
import { saveAgentOutput } from "@/repositories/outputs.repository";
import { createResearchSession, diversifyByDomain, enforceClaimEvidence, resultText, type IdeaProfile } from "@/services/webSearch/brainstormingResearch.service";
import { IdeaProfileSchema } from "../similarProductsResearcher/similarProductsResearcher.schema";
import { BrainstormingTechStructuredSchema, type BrainstormingTechStructured } from "./brainstormingTechResearcher.schema";
import { brainstormingTechResearcherPrompt } from "./brainstormingTechResearcher.prompt";
import { isConfigured } from "@/app/config/features.config";

const NeedsSchema = z.object({ areas: z.array(z.object({ name: z.string(), searchTerms: z.array(z.string()) })), mentionedTechnologies: z.array(z.object({ name: z.string(), transcriptQuote: z.string() })) });
const TechnologyCandidatesSchema = z.object({ options: z.array(z.object({ name: z.string(), area: z.enum(["Modules and libraries", "Hardware", "Apps and services"]), query: z.string() })) });
const ModelClaimSchema = z.object({ text: z.string(), sourceUrls: z.array(z.string()) });
const TechnologyModelOutputSchema = BrainstormingTechStructuredSchema.extend({
    areas: z.array(z.object({ name: z.string(), options: z.array(z.object({
        name: z.string(), type: z.string(), whatItDoes: ModelClaimSchema, whyItFits: ModelClaimSchema,
        pros: z.array(ModelClaimSchema), cons: z.array(ModelClaimSchema), maturity: ModelClaimSchema.optional(),
        licenseOrPricing: ModelClaimSchema.optional(), documentationUrl: z.string(), documentationTitle: z.string(),
        mentionedInConversation: z.boolean(), deprecated: z.boolean(),
    })) })),
    mentionedAssessment: z.array(z.object({ name: z.string(), status: z.string(), assessment: ModelClaimSchema })),
    starterStack: z.array(z.object({ area: z.string(), option: z.string(), reason: ModelClaimSchema })),
    researchTrace: z.object({ queries: z.array(z.object({ q: z.string(), resultCount: z.number().int().nonnegative(), ms: z.number().nonnegative() })), urlsExtracted: z.array(z.string()), urlsVerified: z.array(z.string()), droppedClaims: z.number().int().nonnegative() }),
});
const markedNorm = (value: string) => value.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const includesTerm = (text: string, term: string) => markedNorm(text).includes(markedNorm(term));
const mentionsSameTechnology = (text: string, name: string) => includesTerm(text, name) || includesTerm(name, text);

export function technologyWasMentioned(transcript: string, name: string, mentioned: Array<{ name: string; transcriptQuote: string }>): boolean {
    return mentioned.some((item) => item.transcriptQuote && includesTerm(transcript, item.transcriptQuote) && (includesTerm(item.name, name) || includesTerm(name, item.name)));
}
export function isDocumentationUrl(url: string, title = "", area?: string): boolean {
    try {
        const parsed = new URL(url);
        if (!["http:", "https:"].includes(parsed.protocol) || /\/(?:blog|news|press|compare|reviews?)\b/iu.test(parsed.pathname)) return false;
        const knownDocsUrl = /(^|\.)docs\./iu.test(parsed.hostname) || /(^|\.)developers?\./iu.test(parsed.hostname) || parsed.hostname === "github.com" || /\/(?:docs?|api|reference|documentation|quickstart|sdk)(?:\/|$)/iu.test(parsed.pathname);
        const docsTitle = /documentation|\bdocs?\b|api reference|developer guide|usage guide|manual|datasheet|specifications/iu.test(title);
        const productSpec = area === "Hardware" && /(?:product|spec|support|manual|datasheet)/iu.test(parsed.pathname) && title.length > 3;
        return knownDocsUrl || docsTitle || productSpec;
    } catch { return false; }
}

export function renderTechMarkdown(value: BrainstormingTechStructured): string {
    const sources = new Map<string, number>();
    for (const item of value.mentionedAssessment) for (const url of item.assessment.sourceUrls) if (!sources.has(url)) sources.set(url, sources.size + 1);
    for (const item of value.starterStack) for (const url of item.reason.sourceUrls) if (!sources.has(url)) sources.set(url, sources.size + 1);
    for (const area of value.areas) for (const option of area.options) {
        const urls = [option.documentationUrl, ...option.whatItDoes.sourceUrls, ...option.whyItFits.sourceUrls, ...option.pros.flatMap((claim) => claim.sourceUrls), ...option.cons.flatMap((claim) => claim.sourceUrls), ...(option.maturity?.sourceUrls ?? []), ...(option.licenseOrPricing?.sourceUrls ?? [])];
        for (const url of urls) if (!sources.has(url)) sources.set(url, sources.size + 1);
    }
    const refs = (urls: string[]) => [...new Set(urls.flatMap((url) => { const id = sources.get(url); return id ? [`[${id}]`] : []; }))].join(" ");
    const lines = ["# Technology options", ""];
    for (const area of value.areas) {
        lines.push(`## ${area.name}`, "| Option | Type | Why it fits | Pros | Cons | Docs |", "| --- | --- | --- | --- | --- | --- |");
        for (const option of area.options) lines.push(`| ${option.name}${option.mentionedInConversation ? " (Mentioned in conversation)" : " (New suggestion)"}${option.maturity ? `<br/>Maturity: ${option.maturity.text} ${refs(option.maturity.sourceUrls)}` : ""}${option.licenseOrPricing ? `<br/>License / price: ${option.licenseOrPricing.text} ${refs(option.licenseOrPricing.sourceUrls)}` : ""} | ${option.type} | ${option.whatItDoes.text} ${refs(option.whatItDoes.sourceUrls)}<br/>Why it fits: ${option.whyItFits.text} ${refs(option.whyItFits.sourceUrls)} | ${option.pros.map((claim) => `${claim.text} ${refs(claim.sourceUrls)}`).join("; ") || "Not found"} | ${option.cons.map((claim) => `${claim.text} ${refs(claim.sourceUrls)}`).join("; ") || "Not found"} | [${option.documentationTitle}](${option.documentationUrl}) [${sources.get(option.documentationUrl)}] |`);
    }
    lines.push("", "## Technologies mentioned in the conversation: assessment");
    lines.push(...(value.mentionedAssessment.length ? value.mentionedAssessment.map((item) => `- **${item.name}** — ${item.status}: ${item.assessment.text} ${refs(item.assessment.sourceUrls)}`) : ["Not mentioned"]));
    lines.push("", "## Suggested starter stack");
    lines.push(...(value.starterStack.length ? value.starterStack.map((item) => `- **${item.area}: ${item.option}** — ${item.reason.text} ${refs(item.reason.sourceUrls)}`) : ["Not enough retrieved evidence to recommend a starter stack."]));
    lines.push("", "## Sources", ...[...sources.entries()].map(([url, id]) => `- [${id}] [${url}](${url})`));
    if (value.flags.includes("limited_results")) lines.push("", "> Limited results: some areas do not yet have three source-verified options.");
    if (value.researchTrace.queries.length) lines.push("", "<details><summary>Research details</summary>", "", "Searches run:", ...value.researchTrace.queries.map((query) => `- ${query.q} (${query.resultCount} results)`), "", "</details>");
    return lines.join("\n");
}

async function inferProfile(state: MainStateType): Promise<IdeaProfile> {
    return invokeModelWithFallback("fast", async (model) => model.withStructuredOutput(IdeaProfileSchema).invoke([
        new SystemMessage("Create a narrow product-category search profile using transcript facts only. The category must name the actual product class, not its broad industry (for example, a voice transcriber belongs in speech-to-text and transcription tools, not generic productivity software). Identify target users, stated features and constraints. Search keywords may include capability terms, but do not assert technology facts."),
        new HumanMessage(JSON.stringify({ transcript: state.transcript.text, outputLanguage: state.outputLanguage })),
    ]));
}

export async function runBrainstormingTechResearcher(state: MainStateType): Promise<AgentNodeResult> {
    const session = createResearchSession({ runId: state.runId, node: "brainstormingTechResearcherAgent" });
    const [profile, needs] = await Promise.all([
        inferProfile(state),
        invokeModelWithFallback("fast", async (model) => model.withStructuredOutput(NeedsSchema).invoke([
            new SystemMessage("Break the idea into exactly these three research areas: 'Modules and libraries', 'Hardware', and 'Apps and services'. For a voice transcriber, include audio capture, streaming, speech recognition, speaker handling, summarization, storage, auth, mobile/frontend and hosting capabilities across the three groups. Give each group 4–8 short English search terms that name implementation needs and current options. Extract every technology the speaker literally names, preserving the exact surrounding quote from the transcript (including mentions such as Whisper, React Native, or similar proper names). Do not make recommendations yet."),
            new HumanMessage(JSON.stringify({ transcript: state.transcript.text, outputLanguage: state.outputLanguage })),
        ])),
    ]);
    const areas = needs.areas.map((area) => area.name);
    const profileWithAreas = { ...profile, searchKeywords: [...new Set([...profile.searchKeywords.slice(0, 4), ...areas, ...needs.areas.flatMap((area) => area.searchTerms)])] };
    const attempt = (state.retryCount.brainstorming ?? 0) + 1;
    const planned = session.planQueries(profileWithAreas, attempt, { mode: "technology", feedback: state.managerFeedback.brainstorming });
    const needsQueries = needs.areas.flatMap((area) => area.searchTerms.slice(0, 2).map((term) => `${term} ${area.name} tools official documentation ${new Date().getFullYear()}`));
    const queries = [...new Set([...(attempt > 1 ? planned.slice(0, 2) : []), ...needsQueries, ...planned])].slice(0, 6);
    const found = diversifyByDomain(await session.searchMany(queries, { timeRange: "year" }), 5).slice(0, 20);
    const urlCandidates = [...new Set(found.map((result) => result.url))].slice(0, 20);
    session.emit(`Extracting documentation and technology sources (${urlCandidates.length} pages)`);
    const extracted = await session.extract(urlCandidates, `Official documentation, current support, pricing and fit for ${profile.coreIdea}`);
    const verified = await session.verifyUrls(urlCandidates, `Verify technology documentation URLs for ${profile.coreIdea}`);
    const extractedByUrl = new Map(extracted.filter((page) => verified.has(page.url)).map((page) => [page.url, page]));
    let sourcePages = found.flatMap((result) => {
        const full = extractedByUrl.get(result.url);
        if (!full) return [];
        return [{ title: result.title, url: result.url, publishedDate: result.published_date ?? undefined, content: resultText({ ...result, raw_content: full.raw_content, content: full.content }).slice(0, 7_000) }];
    });
    const candidates = await invokeModelWithFallback("fast", async (model) => model.withStructuredOutput(TechnologyCandidatesSchema).invoke([
        new SystemMessage("From the retrieved pages only, identify up to three real technology or service names per area. Do not invent names or assert facts. For each name, provide a concise English search query for its official documentation. Use only these exact area names: Modules and libraries, Hardware, Apps and services."),
        new HumanMessage(JSON.stringify({ areas: needs.areas, sourcePages })),
    ]));
    const retrievedText = sourcePages.map((page) => `${page.title}\n${page.content}`).join("\n").toLocaleLowerCase();
    const verifiedCandidates = candidates.options.filter((candidate) => retrievedText.includes(candidate.name.toLocaleLowerCase())).slice(0, 9);
    const docsQueries = needs.areas.flatMap((area) => {
        const areaOptions = verifiedCandidates.filter((candidate) => candidate.area === area.name).slice(0, 3);
        return areaOptions.length ? [`${areaOptions.map((candidate) => candidate.name).join(" OR ")} ${areaOptions.map((candidate) => candidate.query).join(" ")} ${area.searchTerms.slice(0, 2).join(" ")} official documentation ${new Date().getFullYear()}`] : [];
    });
    const docsResults = await session.searchMany(docsQueries, { timeRange: "year", maxResults: 4 });
    const docsExtracted = await session.extract([...new Set(docsResults.map((result) => result.url))].slice(0, 20), `Official documentation and current product details for ${verifiedCandidates.map((candidate) => candidate.name).join(", ")}`);
    const docsVerified = await session.verifyUrls(docsExtracted.map((page) => page.url), "Verify the official technology documentation pages");
    const docsByUrl = new Map(docsExtracted.filter((page) => docsVerified.has(page.url)).map((page) => [page.url, page]));
    sourcePages = [...sourcePages, ...docsResults.flatMap((result) => {
        const full = docsByUrl.get(result.url);
        if (!full) return [];
        return [{ title: result.title, url: result.url, publishedDate: result.published_date ?? undefined, content: resultText({ ...result, raw_content: full.raw_content, content: full.content }).slice(0, 7_000) }];
    })];
    const allowed = new Set(sourcePages.map((page) => page.url));
    const verifiedDocumentationFor = (technologyName: string) => {
        const candidate = verifiedCandidates.find((item) => mentionsSameTechnology(item.name, technologyName));
        if (!candidate) return undefined;
        return docsResults.find((result) => docsVerified.has(result.url) && isDocumentationUrl(result.url, result.title, candidate.area) && mentionsSameTechnology(`${result.title} ${result.url} ${result.content}`, candidate.name))?.url;
    };
    const output = await invokeModelWithFallback("smart", async (model) => model.withStructuredOutput(TechnologyModelOutputSchema).invoke([
        new SystemMessage(`${brainstormingTechResearcherPrompt}\nReturn exactly the three capability groups: Modules and libraries, Hardware, and Apps and services. Use only the researched candidate technologies and products in the supplied source pages; aim for at least three source-verified options in each group. The Hardware group must cover practical student audio-capture equipment such as device microphones, headsets or recorders; exclude industrial routers and unrelated IoT gateways. Every factual statement including fit, pros, cons, maturity, license or price needs at least one exact sourceUrl from the supplied extracted pages. Documentation URLs must be exact, verified official documentation URLs from those pages; do not use blogs or comparison articles as documentation links. If an area has fewer than three supported choices, return only supported choices and let the limited-results flag say so. Tag mentionedInConversation only when the technology appears in the transcript. Recommend a starter stack with sourced reasoning. Use ${state.outputLanguage}. Do not claim latest versions without dated source evidence.`),
        new HumanMessage(JSON.stringify({ transcript: state.transcript.text, profile, needs, candidates: verifiedCandidates, managerFeedback: state.managerFeedback.brainstorming, sourcePages })),
    ]));
    let dropped = 0;
    const normalizedAreas = output.areas.map((area) => ({
        ...area,
        options: area.options.flatMap((option) => {
            if (area.name === "Hardware" && /industrial|router|gateway|iot/iu.test(`${option.name} ${option.type} ${option.whatItDoes.text}`) && !/microphone|headset|recorder|audio capture/iu.test(`${option.name} ${option.type} ${option.whatItDoes.text}`)) { dropped += 1; return []; }
            const documentationUrl = allowed.has(option.documentationUrl) && verified.has(option.documentationUrl) && isDocumentationUrl(option.documentationUrl, option.documentationTitle, area.name) ? option.documentationUrl : verifiedDocumentationFor(option.name);
            if (!documentationUrl || !allowed.has(documentationUrl) || !verified.has(documentationUrl)) { dropped += 1; return []; }
            const what = enforceClaimEvidence([option.whatItDoes, option.whyItFits], allowed); const pros = enforceClaimEvidence(option.pros, allowed); const cons = enforceClaimEvidence(option.cons, allowed);
            dropped += what.dropped + pros.dropped + cons.dropped;
            if (!what.claims[0] || !what.claims[1]) return [];
            const mentionedInConversation = technologyWasMentioned(state.transcript.text, option.name, needs.mentionedTechnologies);
            const maturity = option.maturity ? enforceClaimEvidence([option.maturity], allowed) : undefined;
            const licenseOrPricing = option.licenseOrPricing ? enforceClaimEvidence([option.licenseOrPricing], allowed) : undefined;
            dropped += (maturity?.dropped ?? 0) + (licenseOrPricing?.dropped ?? 0);
            return [{ ...option, documentationUrl, whatItDoes: what.claims[0], whyItFits: what.claims[1], pros: pros.claims, cons: cons.claims, mentionedInConversation, maturity: maturity?.claims[0], licenseOrPricing: licenseOrPricing?.claims[0] }];
        }),
    }));
    const mentionedAssessment = output.mentionedAssessment.flatMap((item) => {
        if (!technologyWasMentioned(state.transcript.text, item.name, needs.mentionedTechnologies)) return [];
        const assessment = enforceClaimEvidence([item.assessment], allowed); dropped += assessment.dropped;
        return assessment.claims.map((claim) => ({ ...item, assessment: claim }));
    });
    const starterStack = output.starterStack.flatMap((item) => {
        const reason = enforceClaimEvidence([item.reason], allowed); dropped += reason.dropped;
        return reason.claims.map((claim) => ({ ...item, reason: claim }));
    });
    session.dropClaims(dropped);
    const flags: BrainstormingTechStructured["flags"] = [];
    if (normalizedAreas.some((area) => area.options.length < 3)) flags.push("limited_results");
    if (!sourcePages.length) flags.push("research_unavailable");
    if (sourcePages.some((source) => source.publishedDate && Number.isFinite(Date.parse(source.publishedDate)) && Date.parse(source.publishedDate) < Date.now() - 18 * 30 * 24 * 60 * 60 * 1000)) flags.push("older_sources");
    const structured = BrainstormingTechStructuredSchema.parse({ ...output, ideaProfile: profile, areas: normalizedAreas, mentionedAssessment, starterStack, researchTrace: session.snapshot(), flags });
    const markdown = renderTechMarkdown(structured);
    const tavilyMissing = !isConfigured("tavily");
    const agentOutput = AgentOutputSchema.parse({ nodeId: "brainstormingTechResearcherAgent", title: "Technology research", markdown, structured, language: state.outputLanguage, flags: flags.map((type) => ({ type: type === "limited_results" ? "needs_review" : "research_unavailable", text: type === "limited_results" ? "Some capability areas need more options" : tavilyMissing ? "Tavily API key not set" : "Research unavailable", reason: type === "research_unavailable" && tavilyMissing ? "Tavily API key not set; research is unavailable." : type })), sources: [...allowed], attempt: (state.retryCount.brainstorming ?? 0) + 1 });
    await saveAgentOutput({ userId: state.userId, conversationId: state.conversationId, runId: state.runId, category: "brainstorming", output: agentOutput });
    return { agentOutputs: { brainstormingTechResearcherAgent: agentOutput } };
}
