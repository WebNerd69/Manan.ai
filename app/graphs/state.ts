import { Annotation } from "@langchain/langgraph";
import { z } from "zod";
import type { ConversationCategory, NodeName } from "@/graphs/nodeNames";

export const TranscriptSegmentSchema = z.object({ text: z.string(), startMs: z.number().nonnegative(), endMs: z.number().nonnegative(), confidence: z.number().min(0).max(1).optional() });
export const TranscriptQualitySchema = z.object({ wordCount: z.number().int().nonnegative(), avgConfidence: z.number().min(0).max(1).optional(), lowConfidenceSpans: z.array(z.string()), detectedLanguages: z.array(z.string()), noiseSuspected: z.boolean() });
export const AgentFlagSchema = z.object({ type: z.enum(["verify", "research_unavailable", "low_confidence", "not_mentioned", "needs_review"]), text: z.string(), reason: z.string() });
export const AgentOutputSchema = z.object({ nodeId: z.string(), title: z.string(), markdown: z.string(), structured: z.unknown().optional(), language: z.string(), flags: z.array(AgentFlagSchema).default([]), sources: z.array(z.string()).default([]), attempt: z.number().int().positive() });
export type AgentOutput = z.infer<typeof AgentOutputSchema>;

export const MainState = Annotation.Root({
  userId: Annotation<string>(), conversationId: Annotation<string>(), runId: Annotation<string>(),
  outputLanguage: Annotation<string>({ value: (_current, update) => update, default: () => "English" }), userTimezone: Annotation<string>({ value: (_current, update) => update, default: () => "Asia/Kolkata" }),
  recordedAt: Annotation<string>({ value: (_current, update) => update, default: () => new Date().toISOString() }),
  transcript: Annotation<{ text: string; segments: z.infer<typeof TranscriptSegmentSchema>[]; language?: string; quality?: z.infer<typeof TranscriptQualitySchema> }>({ value: (_current, update) => update, default: () => ({ text: "", segments: [] }) }),
  category: Annotation<ConversationCategory | undefined>({ value: (_current, update) => update }), categoryConfidence: Annotation<number>({ value: (_current, update) => update, default: () => 0 }), categoryOverride: Annotation<ConversationCategory | undefined>({ value: (_current, update) => update }),
  subCategory: Annotation<"doctorsAppointment" | "medicalShop" | "economic" | undefined>({ value: (_current, update) => update }),
  retrievedContext: Annotation<AgentOutput[]>({ reducer: (left, right) => [...left, ...right], default: () => [] }),
  agentOutputs: Annotation<Record<string, AgentOutput>>({ reducer: (left, right) => ({ ...left, ...right }), default: () => ({}) }),
  agentData: Annotation<Record<string, unknown>>({ reducer: (left, right) => ({ ...left, ...right }), default: () => ({}) }),
  managerVerdicts: Annotation<Record<string, boolean>>({ reducer: (left, right) => ({ ...left, ...right }), default: () => ({}) }),
  managerFeedback: Annotation<Record<string, string>>({ reducer: (left, right) => ({ ...left, ...right }), default: () => ({}) }),
  retryCount: Annotation<Record<string, number>>({ reducer: (left, right) => ({ ...left, ...right }), default: () => ({}) }),
  mergedMarkdown: Annotation<Record<string, string>>({ reducer: (left, right) => ({ ...left, ...right }), default: () => ({}) }),
  finalMarkdown: Annotation<string | undefined>({ value: (_current, update) => update }),
  reminders: Annotation<unknown[]>({ reducer: (left, right) => [...left, ...right], default: () => [] }),
  tasks: Annotation<unknown[]>({ reducer: (left, right) => [...left, ...right], default: () => [] }),
  flags: Annotation<z.infer<typeof AgentFlagSchema>[]>({ reducer: (left, right) => [...left, ...right], default: () => [] }),
  status: Annotation<"running" | "awaiting_category" | "needs_review" | "completed" | "failed" | "insufficient_transcript">({ value: (_current, update) => update, default: () => "running" }),
});

export type MainStateType = typeof MainState.State;
export type AgentNodeResult = Partial<MainStateType>;

export function mergeOutputsByKey(current: Record<string, AgentOutput>, update: Record<string, AgentOutput>): Record<string, AgentOutput> {
  return { ...current, ...update };
}

export function resetCategoryOutputs(outputs: Record<string, AgentOutput>, nodeIds: readonly NodeName[]): Record<string, AgentOutput> {
  const next = { ...outputs };
  for (const nodeId of nodeIds) delete next[nodeId];
  return next;
}
