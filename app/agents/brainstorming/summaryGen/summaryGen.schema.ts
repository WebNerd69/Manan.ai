import { z } from "zod";

export const SummaryGenStructuredSchema = z.object({
    coreIdea: z.object({ text: z.string(), sourceQuote: z.string() }),
    ideasDiscussed: z.array(z.object({ text: z.string(), sourceQuote: z.string() })),
    decisionsMade: z.array(z.object({ text: z.string(), sourceQuote: z.string() })),
    problemsAndChallenges: z.array(z.object({ text: z.string(), sourceQuote: z.string() })),
    technologiesMentioned: z.array(z.object({ text: z.string(), sourceQuote: z.string() })),
    questionsAndUnresolvedThoughts: z.array(z.object({ text: z.string(), sourceQuote: z.string() })),
    personalisedSummary: z.object({ text: z.string(), sourceQuote: z.string() }),
    alternateApproachesDiscussed: z.array(z.object({ text: z.string(), sourceQuote: z.string() })),
    alternateApproachesSuggested: z.array(z.object({
        idea: z.string(), difference: z.string(), tradeoffs: z.string(), whenBetter: z.string(), firstStep: z.string(),
        origin: z.enum(["suggested"]), ungrounded: z.boolean(), sourceUrls: z.array(z.string().url()),
    })),
    researchTrace: z.object({ queries: z.array(z.object({ q: z.string(), resultCount: z.number().int().nonnegative(), ms: z.number().nonnegative() })), urlsExtracted: z.array(z.string().url()), urlsVerified: z.array(z.string().url()), droppedClaims: z.number().int().nonnegative() }),
    flags: z.array(z.enum(["limited_results", "research_unavailable"])),
});
export type SummaryGenStructured = z.infer<typeof SummaryGenStructuredSchema>;
