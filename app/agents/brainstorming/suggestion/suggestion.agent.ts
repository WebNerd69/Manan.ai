import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { AgentOutputSchema, type AgentNodeResult, type MainStateType } from "@/graphs/state";
import { invokeModelWithFallback } from "@/setups/llm/gemini.setup";
import { saveAgentOutput } from "@/repositories/outputs.repository";
import { z } from "zod";
import { SimilarProductsStructuredSchema } from "../similarProductsResearcher/similarProductsResearcher.schema";
import { SuggestionStructuredSchema } from "./suggestion.schema";
import { suggestionPrompt } from "./suggestion.prompt";

const SuggestionModelSchema = SuggestionStructuredSchema.extend({
    suggestions: z.array(z.object({
        idea: z.string(), differentiator: z.string(), firstStep: z.string(),
        productGaps: z.array(z.object({ productName: z.string(), gap: z.string(), sourceUrls: z.array(z.string()) })),
        sourceUrls: z.array(z.string()),
    })),
    researchTrace: z.object({ queries: z.array(z.object({ q: z.string(), resultCount: z.number().int().nonnegative(), ms: z.number().nonnegative() })), urlsExtracted: z.array(z.string()), urlsVerified: z.array(z.string()), droppedClaims: z.number().int().nonnegative() }),
});

export function renderSuggestionMarkdown(value: typeof SuggestionStructuredSchema._output) {
    const lines = ["# Ways to stand out"];
    for (const [index, item] of value.suggestions.entries()) {
        lines.push("", `## ${index + 1}. ${item.idea}`, `**Differentiator:** ${item.differentiator}`, `**First step:** ${item.firstStep}`, "**Competitor evidence:**");
        lines.push(...item.productGaps.map((gap) => `- ${gap.productName}: ${gap.gap} ${gap.sourceUrls.map((url) => `[Source](${url})`).join(" ")}`));
    }
    if (value.flags.includes("limited_results")) lines.push("", "Limited results: competitor research was too thin for strong positioning ideas.");
    return lines.join("\n");
}

export async function runSuggestion(state: MainStateType): Promise<AgentNodeResult> {
    const products = SimilarProductsStructuredSchema.safeParse(state.agentOutputs.similarProductsResearcherAgent?.structured);
    const input = products.success ? {
        ideaProfile: products.data.ideaProfile,
        products: products.data.products.map((product) => ({ name: product.name, pros: product.pros, cons: product.cons })),
        comparison: products.data.comparison,
        marketGaps: products.data.marketGaps,
        researchTrace: products.data.researchTrace,
        evidenceUrls: [...new Set(products.data.products.flatMap((product) => product.sources.map((source) => source.url)))],
    } : { ideaProfile: { coreIdea: state.transcript.text }, products: [], comparison: { features: [], products: [] }, marketGaps: [], researchTrace: null, evidenceUrls: [] };
    const result = await invokeModelWithFallback("smart", async (model) => model.withStructuredOutput(SuggestionModelSchema).invoke([
        new SystemMessage(`${suggestionPrompt} Consume the structured competitor weaknesses, market gaps and comparison from the similar-products researcher. Suggest how to stand out against those existing products, not alternate architectures for the same idea. Each suggestion must name the product gap it addresses and cite only evidenceUrls that prove that specific gap. Use ${state.outputLanguage}. If the evidence is missing, return no suggestion instead of inventing a weakness.`),
        new HumanMessage(JSON.stringify({ transcript: state.transcript.text, outputLanguage: state.outputLanguage, research: input, managerFeedback: state.managerFeedback.brainstorming ?? "" })),
    ]));
    const permitted = new Set(input.evidenceUrls);
    let dropped = 0;
    const suggestions = result.suggestions.flatMap((suggestion) => {
        const knownGaps = [
            ...input.products.flatMap((product) => product.cons.map((claim) => ({ productName: product.name, text: claim.text, sourceUrls: claim.sourceUrls }))),
            ...(products.success ? products.data.marketGaps.flatMap((claim) => products.data.products.filter((product) => claim.sourceUrls.some((url) => product.sources.some((source) => source.url === url))).map((product) => ({ productName: product.name, text: claim.text, sourceUrls: claim.sourceUrls }))) : []),
        ];
        const gaps = suggestion.productGaps.map((gap) => ({ ...gap, sourceUrls: gap.sourceUrls.filter((url) => permitted.has(url)) })).filter((gap) => gap.sourceUrls.length && knownGaps.some((known) => known.productName.toLocaleLowerCase() === gap.productName.toLocaleLowerCase() && known.sourceUrls.some((url) => gap.sourceUrls.includes(url))));
        const sourceUrls = [...new Set(suggestion.sourceUrls.filter((url) => permitted.has(url) && gaps.some((gap) => gap.sourceUrls.includes(url))))];
        if (!gaps.length || !sourceUrls.length) { dropped += 1; return []; }
        return [{ ...suggestion, productGaps: gaps, sourceUrls }];
    });
    const flags = !products.success || suggestions.length < 3 ? ["limited_results" as const] : [];
    const structured = SuggestionStructuredSchema.parse({ suggestions, researchTrace: products.success ? products.data.researchTrace : { queries: [], urlsExtracted: [], urlsVerified: [], droppedClaims: dropped }, flags });
    const output = AgentOutputSchema.parse({ nodeId: "suggestionAgent", title: "Ways to stand out", markdown: renderSuggestionMarkdown(structured), structured, language: state.outputLanguage, flags: flags.map((type) => ({ type: "needs_review", text: "Positioning suggestions are limited", reason: type })), sources: [...new Set(suggestions.flatMap((item) => item.sourceUrls))], attempt: (state.retryCount.brainstorming ?? 0) + 1 });
    await saveAgentOutput({ userId: state.userId, conversationId: state.conversationId, runId: state.runId, category: "brainstorming", output });
    return { agentOutputs: { suggestionAgent: output } };
}
