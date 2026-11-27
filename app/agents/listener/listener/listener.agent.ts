import { AgentOutputSchema, type AgentNodeResult, type MainStateType } from "../../../graphs/state";
import { getEnv } from "../../../config/env.config";
import { saveAgentOutput } from "../../../repositories/outputs.repository";

export async function runListener(state: MainStateType): Promise<AgentNodeResult> {
    const words = state.transcript.text.trim().split(/\s+/u).filter(Boolean);
    const confidences = state.transcript.segments.flatMap((segment) => segment.confidence === undefined ? [] : [segment.confidence]);
    const averageConfidence = confidences.length ? confidences.reduce((sum, confidence) => sum + confidence, 0) / confidences.length : undefined;
    const lowConfidenceSpans = state.transcript.segments.filter((segment) => (segment.confidence ?? 1) < 0.6).map((segment) => segment.text);
    const quality = {
        wordCount: words.length,
        avgConfidence: averageConfidence,
        lowConfidenceSpans,
        detectedLanguages: state.transcript.language ? [state.transcript.language] : [],
        noiseSuspected: averageConfidence !== undefined && averageConfidence < 0.5,
    };
    const transcript = { ...state.transcript, quality };
    const output = AgentOutputSchema.parse({
        nodeId: "listenerNode",
        title: "Transcript quality",
        markdown: `Transcript contains ${words.length} words; average confidence ${averageConfidence?.toFixed(2) ?? "unknown"}.`,
        structured: quality,
        language: state.outputLanguage,
        flags: lowConfidenceSpans.map((text) => ({ type: "low_confidence" as const, text, reason: "AssemblyAI word confidence is below 0.6" })),
        sources: [],
        attempt: 1,
    });
    await saveAgentOutput({ userId: state.userId, conversationId: state.conversationId, runId: state.runId, category: state.category, output });
    return {
        transcript,
        agentOutputs: { listenerNode: output },
        status: words.length < getEnv().MIN_TRANSCRIPT_WORDS ? "insufficient_transcript" : "running",
        flags: lowConfidenceSpans.map((text) => ({ type: "low_confidence" as const, text, reason: "AssemblyAI word confidence is below 0.6" })),
    };
}
