import { z } from "zod";
export const CategorySchema = z.enum(["classroom", "workMeeting", "brainstorming", "dayToDay"]);
export const SubCategorySchema = z.enum(["doctorsAppointment", "medicalShop", "economic"]);
export const RunStatusSchema = z.enum(["created", "running", "awaiting_category", "needs_review", "completed", "failed", "insufficient_transcript"]);
export const TranscriptSegmentSchema = z.object({ text: z.string(), startMs: z.number().nonnegative(), endMs: z.number().nonnegative(), confidence: z.number().min(0).max(1).optional() });
export type TranscriptSegment = z.infer<typeof TranscriptSegmentSchema>;
const OptionalLanguageSchema = z.string().nullable().transform((value) => value ?? undefined).optional();
export const ConversationSchema = z.object({ _id: z.union([z.string(), z.object({ $oid: z.string() })]).optional(), id: z.string().optional(), title: z.string().optional(), category: CategorySchema.optional(), subCategory: SubCategorySchema.optional(), outputLanguage: z.string().optional(), userTimezone: z.string().optional(), language: OptionalLanguageSchema, detectedLanguages: z.array(z.string()).optional(), status: RunStatusSchema.optional(), activeRunId: z.string().optional(), latestRunId: z.string().optional(), recordedAt: z.union([z.string(), z.date()]).optional(), createdAt: z.union([z.string(), z.date()]).optional(), transcript: z.object({ text: z.string().optional(), segments: z.array(TranscriptSegmentSchema).optional(), language: OptionalLanguageSchema }).optional() }).passthrough();
export const ConversationListSchema = z.array(ConversationSchema);
export const OutputSchema = z.object({ _id: z.unknown().optional(), outputId:z.string().optional(), nodeId: z.string(), title: z.string(), markdown: z.string(), structured: z.unknown().optional(), category: CategorySchema.nullable().transform((value) => value ?? undefined).optional(), language: z.string().optional(), flags: z.array(z.object({ type: z.string(), text: z.string(), reason: z.string().optional() })).default([]), sources: z.array(z.string()).default([]), attempt: z.number().optional() }).passthrough();
export const OutputListSchema = z.array(OutputSchema);
export type Conversation = z.infer<typeof ConversationSchema>;
export type Output = z.infer<typeof OutputSchema>;
export function conversationId(value: Conversation): string { return value.id ?? (typeof value._id === "string" ? value._id : value._id?.$oid ?? ""); }
