import { z } from "zod";
const HttpUrlSchema = z.string().url().refine((value) => ["http:", "https:"].includes(new URL(value).protocol));

export const IdeaProfileSchema = z.object({
    coreIdea: z.string().min(1), targetUsers: z.array(z.string()), domain: z.string().min(1), category: z.string().min(1),
    keyFeatures: z.array(z.string()), constraints: z.array(z.string()), searchKeywords: z.array(z.string()),
});
export const SourcedClaimSchema = z.object({ text: z.string().min(1), sourceUrls: z.array(HttpUrlSchema).min(1) });
export const ResearchSourceSchema = z.object({ title: z.string().min(1), url: HttpUrlSchema, publishedDate: z.string().optional(), kind: z.enum(["vendor", "independent", "documentation", "community", "other"]).default("other") });
export const ProductSchema = z.object({
    name: z.string().min(1), url: HttpUrlSchema, relationship: z.enum(["direct", "adjacent"]).default("direct"),
    overview: SourcedClaimSchema,
    targetUsers: z.array(SourcedClaimSchema),
    keyFeatures: z.array(SourcedClaimSchema),
    pricing: z.object({ text: z.string(), sourceUrls: z.array(z.string().url()), asOf: z.string().optional() }),
    pros: z.array(SourcedClaimSchema.extend({ marketingOnly: z.boolean().default(false) })),
    cons: z.array(SourcedClaimSchema),
    confidence: z.enum(["high", "medium", "low"]),
    sources: z.array(ResearchSourceSchema),
});
export const SimilarProductsStructuredSchema = z.object({
    ideaProfile: IdeaProfileSchema,
    products: z.array(ProductSchema),
    comparison: z.object({ features: z.array(z.string()), products: z.array(z.object({ name: z.string(), values: z.record(z.string(), z.string()), sourceUrls: z.array(z.string().url()) })) }),
    marketGaps: z.array(SourcedClaimSchema),
    researchTrace: z.object({ queries: z.array(z.object({ q: z.string(), resultCount: z.number().int().nonnegative(), ms: z.number().nonnegative() })), urlsExtracted: z.array(z.string().url()), urlsVerified: z.array(z.string().url()), droppedClaims: z.number().int().nonnegative() }),
    flags: z.array(z.enum(["limited_results", "research_unavailable", "older_sources", "no_direct_competitors"])),
});
export type SimilarProductsStructured = z.infer<typeof SimilarProductsStructuredSchema>;
