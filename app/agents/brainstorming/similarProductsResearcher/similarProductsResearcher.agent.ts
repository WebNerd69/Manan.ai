import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { z } from "zod";
import { AgentOutputSchema, type AgentNodeResult, type MainStateType } from "@/graphs/state";
import { invokeModelWithFallback } from "@/setups/llm/gemini.setup";
import { saveAgentOutput } from "@/repositories/outputs.repository";
import { getEnv } from "@/config/env.config";
import { createResearchSession, diversifyByDomain, enforceClaimEvidence, resultText, type IdeaProfile } from "@/services/webSearch/brainstormingResearch.service";
import { IdeaProfileSchema, SimilarProductsStructuredSchema, type SimilarProductsStructured } from "./similarProductsResearcher.schema";
import { similarProductsResearcherPrompt } from "./similarProductsResearcher.prompt";
import { isConfigured } from "@/app/config/features.config";

const CandidateSchema = z.object({ name: z.string().min(1), url: z.string(), oneLiner: z.string(), relationship: z.enum(["direct", "adjacent"]) });
const CandidateListSchema = z.object({ products: z.array(CandidateSchema) });
const ProductAnalysisSchema = z.object({
    name: z.string(), url: z.string(), overview: z.object({ text: z.string(), sourceUrls: z.array(z.string()) }),
    targetUsers: z.array(z.object({ text: z.string(), sourceUrls: z.array(z.string()) })),
    keyFeatures: z.array(z.object({ text: z.string(), sourceUrls: z.array(z.string()) })),
    pricing: z.object({ text: z.string(), sourceUrls: z.array(z.string()), asOf: z.string().optional() }),
    pros: z.array(z.object({ text: z.string(), sourceUrls: z.array(z.string()), marketingOnly: z.boolean() })),
    cons: z.array(z.object({ text: z.string(), sourceUrls: z.array(z.string()) })),
    confidence: z.enum(["high", "medium", "low"]),
});
const LandscapeSchema = z.object({
    comparison: z.object({ features: z.array(z.string()), products: z.array(z.object({ name: z.string(), values: z.array(z.object({ feature: z.string(), value: z.string() })), sourceUrls: z.array(z.string()) })) }),
    marketGaps: z.array(z.object({ text: z.string(), sourceUrls: z.array(z.string()) })),
});
const phrase = (state: MainStateType) => ({ transcript: state.transcript.text, outputLanguage: state.outputLanguage, managerFeedback: state.managerFeedback.brainstorming ?? "" });
const currentAttempt = (state: MainStateType) => (state.retryCount.brainstorming ?? 0) + 1;
const shortSource = (source: { title: string; url: string; published_date?: string | null; raw_content?: string | null; content: string }, kind: "vendor" | "independent" | "other") => ({ title: source.title, url: source.url, ...(source.published_date ? { publishedDate: source.published_date } : {}), kind, content: resultText(source).slice(0, 5_500) });
function numberedClaim(text: string, urls: string[], sourceIds: Map<string, number>) {
    const refs = urls.flatMap((url) => { const id = sourceIds.get(url); return id === undefined ? [] : [`[${id + 1}]`]; });
    return `${text}${refs.length ? ` ${[...new Set(refs)].join(" ")}` : ""}`;
}
export function mentionsProduct(text: string, name: string): boolean {
    const normalizedText = text.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    const tokens = name.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(/\s+/u).filter((token) => token.length > 2 && !["the", "app", "tool", "ai"].includes(token));
    return Boolean(normalizedText && (normalizedText.includes(name.toLocaleLowerCase()) || tokens.length > 0 && tokens.every((token) => normalizedText.includes(token))));
}

export function renderSimilarProductsMarkdown(value: SimilarProductsStructured): string {
    const sourceRows = new Map<string, number>();
    for (const product of value.products) for (const source of product.sources) if (!sourceRows.has(source.url)) sourceRows.set(source.url, sourceRows.size);
    const lines = ["# Similar products", "", `## Idea profile`, `- Core idea: ${value.ideaProfile.coreIdea}`, `- Category: ${value.ideaProfile.category}`, `- Target users: ${value.ideaProfile.targetUsers.join(", ") || "Not mentioned"}`];
    for (const [index, product] of value.products.entries()) {
        lines.push("", `## ${product.name}${product.relationship === "adjacent" ? " (closest adjacent option)" : ""}`, `**Overview:** ${numberedClaim(product.overview.text, product.overview.sourceUrls, sourceRows)}`, `**Link:** [${product.name}](${product.url})`);
        lines.push("", "### Pros", ...(product.pros.length ? product.pros.map((claim) => `- ${numberedClaim(claim.text, claim.sourceUrls, sourceRows)}${claim.marketingOnly ? " (Vendor claim)" : ""}`) : ["- Not mentioned in the retrieved sources"]));
        lines.push("", "### Cons and limitations", ...(product.cons.length ? product.cons.map((claim) => `- ${numberedClaim(claim.text, claim.sourceUrls, sourceRows)}`) : ["- Not found in the retrieved sources"]));
        lines.push("", "### Pricing", product.pricing.text ? numberedClaim(product.pricing.text, product.pricing.sourceUrls, sourceRows) : "Not stated in the retrieved sources.");
        lines.push("", "### Sources", ...product.sources.map((source) => { const prior = sourceRows.get(source.url); const id = prior ?? sourceRows.size; sourceRows.set(source.url, id); return `- [${id + 1}] [${source.title}](${source.url})${source.publishedDate ? ` (${source.publishedDate})` : ""}`; }));
        if (index === 0) lines.push("");
    }
    lines.push("", "## Comparison table", "| Feature | " + value.products.map((product) => product.name).join(" | ") + " |", "| --- | " + value.products.map(() => "---").join(" | ") + " |", ...value.comparison.features.map((feature) => `| ${feature} | ${value.products.map((product) => { const row = value.comparison.products.find((item) => item.name === product.name); return `${row?.values[feature] ?? "Not found"} ${numberedClaim("", row?.sourceUrls ?? [], sourceRows)}`; }).join(" | ")} |`));
    lines.push("", "## Market gaps", ...(value.marketGaps.length ? value.marketGaps.map((gap) => `- ${numberedClaim(gap.text, gap.sourceUrls, sourceRows)}`) : ["- No supported market gap was identified in the retrieved sources."]));
    if (value.flags.includes("limited_results")) lines.push("", "> Limited results: fewer than three comparable products had enough source material to summarize safely.");
    if (value.flags.includes("no_direct_competitors")) lines.push("", "> No direct competitors were found; the products below are adjacent options.");
    if (value.researchTrace.queries.length) lines.push("", "<details><summary>Research details</summary>", "", "Searches run:", ...value.researchTrace.queries.map((query) => `- ${query.q} (${query.resultCount} results)`), "", "</details>");
    return lines.join("\n");
}

async function inferProfile(state: MainStateType): Promise<IdeaProfile> {
    return invokeModelWithFallback("fast", async (model) => model.withStructuredOutput(IdeaProfileSchema).invoke([
        new SystemMessage("Build a narrow product-category search profile from the transcript. The category must name the actual product class, not its broad industry (for example, a voice transcriber belongs in speech-to-text and transcription tools, not generic productivity software). Identify the main idea, users, requested features and explicit constraints. Do not add product or technology facts. Keep searchKeywords concise and useful for English web searches."),
        new HumanMessage(JSON.stringify(phrase(state))),
    ]));
}
async function findCandidates(state: MainStateType, profile: IdeaProfile, pages: Array<{ title: string; url: string; content: string }>) {
    const allowed = new Map(pages.map((page) => [page.url, page]));
    const result = await invokeModelWithFallback("fast", async (model) => model.withStructuredOutput(CandidateListSchema).invoke([
        new SystemMessage("Identify as many distinct real products as the retrieved search results support, aiming for at least six candidates so later source verification can keep the strongest three. Copy the exact product name and URL from a supplied result; prefer the product's own site, and use comparison/review pages only as research sources. Mark relationship direct only if it solves the same core problem; otherwise mark adjacent. Include closest adjacent products if direct competitors are scarce. Do not invent products or URLs."),
        new HumanMessage(JSON.stringify({ profile, pages })),
    ]));
    const found = result.products.flatMap((candidate) => {
        const page = allowed.get(candidate.url) ?? pages.find((item) => mentionsProduct(`${item.title} ${item.content}`, candidate.name));
        if (!page || !mentionsProduct(`${page.title} ${page.content}`, candidate.name)) return [];
        return [{ ...candidate, page }];
    });
    return [...new Map(found.map((candidate) => [candidate.name.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(), candidate])).values()].slice(0, getEnv().RESEARCH_MAX_PRODUCTS);
}

export async function runSimilarProductsResearcher(state: MainStateType): Promise<AgentNodeResult> {
    const session = createResearchSession({ runId: state.runId, node: "similarProductsResearcherAgent" });
    const profile = await inferProfile(state);
    const attempt = currentAttempt(state);
    let discovery = await session.searchMany(session.planQueries(profile, attempt, { mode: "products", feedback: state.managerFeedback.brainstorming, maxQueries: 8 }), { timeRange: "year" });
    let candidates = await findCandidates(state, profile, discovery.map(({ title, url, content }) => ({ title, url, content })));
    for (let wideRound = 0; wideRound < 2 && candidates.length < 3; wideRound += 1) {
        const queries = session.planQueries(profile, attempt + wideRound + 1, { mode: "products", feedback: state.managerFeedback.brainstorming, maxQueries: 1 });
        discovery = [...discovery, ...await session.searchMany(queries, { timeRange: "year" })];
        candidates = await findCandidates(state, profile, discovery.map(({ title, url, content }) => ({ title, url, content })));
    }
    const selected = candidates.slice(0, getEnv().RESEARCH_MAX_PRODUCTS);
    const deepResults = await Promise.all(selected.map(async (product) => {
        session.emit(`Researching ${product.name}`);
        const queries = session.planQueries(profile, attempt, { mode: "products", productName: product.name, maxQueries: 2 });
        return { product, results: (await session.searchMany(queries, { timeRange: "year" })).filter((result) => result.url !== product.url || result.title.toLowerCase().includes(product.name.toLowerCase())) };
    }));
    const sourceChoices = deepResults.map(({ product, results }) => {
        const independent = diversifyByDomain(results.filter((result) => new URL(result.url).hostname.replace(/^www\./u, "") !== new URL(product.url).hostname.replace(/^www\./u, "") && mentionsProduct(`${result.title} ${result.content}`, product.name)), 1).slice(0, 2);
        return { product, pages: [product.page, ...independent].slice(0, 3) };
    });
    const allUrls = [...new Set(sourceChoices.flatMap(({ pages }) => pages.map((page) => page.url)))].slice(0, 20);
    const extractionQuery = `Product features, pricing, limitations and independent reviews for ${profile.coreIdea}`;
    const extracted = await session.extract(allUrls, extractionQuery);
    const extractedMap = new Map(extracted.map((page) => [page.url, page]));
    const verifiedUrls = await session.verifyUrls(allUrls, extractionQuery);
    const sourceDocs = sourceChoices.map(({ product, pages }) => ({ product, pages: pages.flatMap((page) => {
        const full = extractedMap.get(page.url);
        if (!full || !verifiedUrls.has(page.url)) return [];
        const officialHost = new URL(product.url).hostname.replace(/^www\./u, "");
        const host = new URL(page.url).hostname.replace(/^www\./u, "");
        const editorialPath = /\/(?:blog|compare|best|review|reviews|alternatives|guides?|articles?)\b/iu.test(new URL(page.url).pathname);
        const kind = host === officialHost && !editorialPath ? "vendor" as const : "independent" as const;
        return [shortSource({ ...page, raw_content: full.raw_content, content: full.content }, kind)];
    }) })).filter(({ pages }) => pages.length >= 2);
    const evidenceUrls = new Set(sourceDocs.flatMap(({ pages }) => pages.map((page) => page.url)));
    const analyses = await Promise.all(sourceDocs.map(async ({ product, pages }) => {
        session.emit(`Synthesizing sourced findings for ${product.name}`);
        const analysis = await invokeModelWithFallback("smart", async (model) => model.withStructuredOutput(ProductAnalysisSchema).invoke([
            new SystemMessage(`${similarProductsResearcherPrompt}\nWrite all output in ${state.outputLanguage}. Only state claims supported by the attached extracted pages; attach exact source URLs to every overview, feature, price, pro and con. Treat vendor marketing as marketingOnly=true. Price must include source and date when stated. Confidence high requires at least two independent sources. Never invent missing facts.`),
            new HumanMessage(JSON.stringify({ candidate: product.name, officialUrl: product.url, managerFeedback: state.managerFeedback.brainstorming, pages })),
        ]));
        if (analysis.name.toLocaleLowerCase() !== product.name.toLocaleLowerCase() || analysis.url !== product.url) return null;
        const allowed = new Set(pages.map((page) => page.url));
        const overview = enforceClaimEvidence([analysis.overview], allowed); const targetUsers = enforceClaimEvidence(analysis.targetUsers, allowed); const keyFeatures = enforceClaimEvidence(analysis.keyFeatures, allowed);
        const pros = enforceClaimEvidence(analysis.pros, allowed); const cons = enforceClaimEvidence(analysis.cons, allowed);
        const pricingValid = analysis.pricing.text && analysis.pricing.sourceUrls.some((url) => allowed.has(url));
        session.dropClaims(overview.dropped + targetUsers.dropped + keyFeatures.dropped + pros.dropped + cons.dropped + (!pricingValid && analysis.pricing.text ? 1 : 0));
        const independentCount = pages.filter((page) => page.kind === "independent").length;
        return {
            name: product.name, url: product.url, relationship: product.relationship, overview: overview.claims[0] ?? { text: "Not enough verified source material to describe this product.", sourceUrls: [product.url] },
            targetUsers: targetUsers.claims, keyFeatures: keyFeatures.claims,
            pricing: pricingValid ? { ...analysis.pricing, sourceUrls: analysis.pricing.sourceUrls.filter((url) => allowed.has(url)) } : { text: "", sourceUrls: [] },
            pros: pros.claims, cons: cons.claims, confidence: independentCount >= 2 ? analysis.confidence : "low" as const, sources: pages,
        };
    }));
    const products = analyses.filter((product): product is NonNullable<typeof product> => product !== null);
    const evidence = new Set(products.flatMap((product) => product.sources.map((source) => source.url)));
    const landscape = await invokeModelWithFallback("smart", async (model) => model.withStructuredOutput(LandscapeSchema).invoke([
        new SystemMessage(`Compare only these researched products. Every value in the comparison and every market gap must cite sourceUrls from supplied evidence. Use ${state.outputLanguage}. Do not make claims beyond the evidence.`),
        new HumanMessage(JSON.stringify({ ideaProfile: profile, products: products.map(({ name, overview, keyFeatures, pros, cons, sources }) => ({ name, overview, keyFeatures, pros, cons, sources })), evidenceUrls: [...evidence] })),
    ]));
    let droppedComparison = 0;
    const comparison = landscape.comparison.products.map((product) => {
        const sourceUrls = product.sourceUrls.filter((url) => evidence.has(url));
        const values = sourceUrls.length ? Object.fromEntries(product.values.filter((item) => Boolean(item.value)).map((item) => [item.feature, item.value])) : {};
        if (!sourceUrls.length && product.values.length) droppedComparison += product.values.length;
        return { ...product, sourceUrls, values };
    });
    session.dropClaims(droppedComparison);
    const marketGaps = enforceClaimEvidence(landscape.marketGaps, evidence); session.dropClaims(marketGaps.dropped);
    const flags: SimilarProductsStructured["flags"] = [];
    if (products.length < 3 || products.some((product) => product.sources.length < 2)) flags.push("limited_results");
    if (discovery.length === 0 || !products.length) flags.push("research_unavailable");
    if (products.length && !products.some((product) => product.relationship === "direct")) flags.push("no_direct_competitors");
    if (products.some((product) => product.sources.some((source) => source.publishedDate && Number.isFinite(Date.parse(source.publishedDate)) && Date.parse(source.publishedDate) < Date.now() - 18 * 30 * 24 * 60 * 60 * 1000))) flags.push("older_sources");
    const structured = SimilarProductsStructuredSchema.parse({ ideaProfile: profile, products, comparison: { ...landscape.comparison, products: comparison }, marketGaps: marketGaps.claims, researchTrace: session.snapshot(), flags });
    const markdown = renderSimilarProductsMarkdown(structured);
    const tavilyMissing = !isConfigured("tavily");
    const output = AgentOutputSchema.parse({ nodeId: "similarProductsResearcherAgent", title: "Similar products", markdown, structured, language: state.outputLanguage, flags: flags.map((type) => ({ type: type === "limited_results" ? "needs_review" : "research_unavailable", text: type === "limited_results" ? "Limited product results" : tavilyMissing ? "Tavily API key not set" : "Research unavailable", reason: type === "research_unavailable" && tavilyMissing ? "Tavily API key not set; research is unavailable." : type })), sources: [...evidence], attempt });
    await saveAgentOutput({ userId: state.userId, conversationId: state.conversationId, runId: state.runId, category: "brainstorming", output });
    return { agentOutputs: { similarProductsResearcherAgent: output } };
}
