import { z } from "zod";

export const SuggestionStructuredSchema = z.object({
    suggestions: z.array(z.object({
        idea: z.string(), differentiator: z.string(), firstStep: z.string(),
        productGaps: z.array(z.object({ productName: z.string(), gap: z.string(), sourceUrls: z.array(z.string().url()) })).min(1),
        sourceUrls: z.array(z.string().url()).min(1),
    })),
    researchTrace: z.object({ queries: z.array(z.object({ q: z.string(), resultCount: z.number().int().nonnegative(), ms: z.number().nonnegative() })), urlsExtracted: z.array(z.string().url()), urlsVerified: z.array(z.string().url()), droppedClaims: z.number().int().nonnegative() }),
    flags: z.array(z.enum(["limited_results", "research_unavailable"])),
});
