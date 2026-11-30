import { z } from "zod";
import { IdeaProfileSchema, SourcedClaimSchema } from "../similarProductsResearcher/similarProductsResearcher.schema";
const HttpUrlSchema = z.string().url().refine((value) => ["http:", "https:"].includes(new URL(value).protocol));

export const TechnologyOptionSchema = z.object({
    name: z.string().min(1), type: z.string().min(1), whatItDoes: SourcedClaimSchema, whyItFits: SourcedClaimSchema,
    pros: z.array(SourcedClaimSchema), cons: z.array(SourcedClaimSchema), maturity: SourcedClaimSchema.optional(),
    licenseOrPricing: SourcedClaimSchema.optional(), documentationUrl: HttpUrlSchema, documentationTitle: z.string().min(1),
    mentionedInConversation: z.boolean(), deprecated: z.boolean().default(false),
});
export const BrainstormingTechStructuredSchema = z.object({
    ideaProfile: IdeaProfileSchema,
    areas: z.array(z.object({ name: z.string().min(1), options: z.array(TechnologyOptionSchema) })),
    mentionedAssessment: z.array(z.object({ name: z.string(), status: z.string(), assessment: SourcedClaimSchema })),
    starterStack: z.array(z.object({ area: z.string(), option: z.string(), reason: SourcedClaimSchema })),
    researchTrace: z.object({ queries: z.array(z.object({ q: z.string(), resultCount: z.number().int().nonnegative(), ms: z.number().nonnegative() })), urlsExtracted: z.array(z.string().url()), urlsVerified: z.array(z.string().url()), droppedClaims: z.number().int().nonnegative() }),
    flags: z.array(z.enum(["limited_results", "research_unavailable", "older_sources"])),
});
export const BrainstormingTechResearcherSchema = z.object({
    nodeId: z.string(), title: z.string(), markdown: z.string(), structured: BrainstormingTechStructuredSchema,
    language: z.string(), flags: z.array(z.object({ type: z.string(), text: z.string(), reason: z.string() })),
    sources: z.array(HttpUrlSchema), attempt: z.number().int().positive(),
});
export type BrainstormingTechStructured = z.infer<typeof BrainstormingTechStructuredSchema>;
