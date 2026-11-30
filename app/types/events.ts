import { z } from "zod";

export const UiMessageSchema = z.object({ text: z.string(), tone: z.enum(["info", "warning", "success", "error"]).default("info") });
export const SessionReadySchema = z.object({ sessionId: z.string(), message: UiMessageSchema });
export const SessionResumedSchema = z.object({ sessionId: z.string(), lastSeq: z.number().int().min(-1) });
export const SessionReconnectingSchema = z.object({ sessionId: z.string(), message: UiMessageSchema });
export const SessionUpstreamReadySchema = z.object({ sessionId: z.string(), message: UiMessageSchema });
export const TranscriptionErrorSchema = z.object({ code: z.string(), message: z.string() });
export const TranscriptionWarningSchema = z.object({ sessionId: z.string(), code: z.string(), message: z.string() });
export const AudioAckSchema = z.object({ sessionId: z.string(), seq: z.number().int().nonnegative() });
export const SessionStartSchema = z.object({ sessionId: z.string().trim().min(1).max(128), languageCodes: z.array(z.string().max(12)).max(12).optional(), keyterms: z.array(z.string().trim().min(1).max(50)).max(100).optional() });
export const SessionResumeRequestSchema = SessionStartSchema.extend({ lastSeq: z.number().int().min(-1) });
export const AudioChunkSchema = SessionStartSchema.extend({
  seq: z.number().int().nonnegative(),
  audio: z.instanceof(Uint8Array).refine((chunk) => chunk.byteLength > 0 && chunk.byteLength <= 64_000),
});
export const SessionStopSchema = SessionStartSchema;
export const TranscriptSegmentSchema = z.object({ text: z.string(), startMs: z.number().nonnegative(), endMs: z.number().nonnegative(), confidence: z.number().min(0).max(1).optional() });
export const TranscriptPartialSchema = z.object({ sessionId: z.string(), seq: z.number().int().nonnegative(), text: z.string(), segments: z.array(TranscriptSegmentSchema).default([]), confidence: z.number().min(0).max(1).optional(), lowConfidence: z.boolean().default(false), language: z.string().optional() });
export const TranscriptFinalSchema = z.object({ sessionId: z.string(), text: z.string(), segments: z.array(TranscriptSegmentSchema).default([]), language: z.string().optional(), quality: z.enum(["good", "low"]) });
export const ClassificationResultSchema = z.object({ category: z.enum(["classroom", "workMeeting", "brainstorming", "dayToDay"]), confidence: z.number().min(0).max(1), message: UiMessageSchema });
export const ClassificationNeedsCategorySchema = z.object({ candidates: z.array(z.string()), confidence: z.number().min(0).max(1), message: UiMessageSchema });
export const GraphNodeStatusSchema = z.object({ node: z.string(), status: z.enum(["started", "completed", "retrying", "failed"]), attempt: z.number().int().positive() });
export const ResearchProgressSchema = z.object({ node: z.string(), activity: z.string(), current: z.number().int().positive().optional(), total: z.number().int().positive().optional() });
export const RunCompletedSchema = z.object({ runId: z.string(), status: z.enum(["completed", "needs_review", "insufficient_transcript"]), outputs: z.array(z.string()) });
export const ReminderCreatedSchema = z.object({ reminderId: z.string(), title: z.string(), status: z.string(), undoToken: z.string().optional() });
export const ChatTokenSchema = z.object({ token: z.string() });
export const ChatSourcesSchema = z.object({ sources: z.array(z.object({ conversationId: z.string(), outputId: z.string(), sourceNode: z.string().optional(), title: z.string(), section: z.string().optional(), externalUrls: z.array(z.string().url().refine((url) => /^https?:\/\//iu.test(url))).default([]) })) });
export const ChatTitleSchema = z.object({ title: z.string().min(1).max(120) });
export const ChatAmendmentSchema = z.object({ id: z.string().uuid(), instruction: z.string().max(500), type: z.enum(["correction", "preference", "note"]), status: z.literal("active") });
export const ChatDoneSchema = z.object({ sessionId: z.uuidv4() });
export const ChatErrorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

export const SocketEventSchemas = {
  "session:ready": SessionReadySchema,
  "session:resumed": SessionResumedSchema,
  "session:reconnecting": SessionReconnectingSchema,
  "session:upstream-ready": SessionUpstreamReadySchema,
  "transcription:error": TranscriptionErrorSchema,
  "transcription:warning": TranscriptionWarningSchema,
  "audio:ack": AudioAckSchema,
  "transcript:partial": TranscriptPartialSchema,
  "transcript:final": TranscriptFinalSchema,
  "graph:node-status": GraphNodeStatusSchema,
  "research:progress": ResearchProgressSchema,
  "reminders:created": ReminderCreatedSchema,
} as const;
export const SseEventSchemas = {
  "classification:result": ClassificationResultSchema,
  "classification:needs_category": ClassificationNeedsCategorySchema,
  "graph:node-status": GraphNodeStatusSchema,
  "run:completed": RunCompletedSchema,
  "chat:token": ChatTokenSchema,
  "chat:sources": ChatSourcesSchema,
  "chat:title": ChatTitleSchema,
  "chat:amendment": ChatAmendmentSchema,
  "chat:done": ChatDoneSchema,
  error: ChatErrorSchema,
} as const;
