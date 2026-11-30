import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { z } from "zod";
import { invokeModelWithFallback } from "@/setups/llm/gemini.setup";
import { AgentOutputSchema, type AgentNodeResult, type AgentOutput, type MainStateType } from "@/graphs/state";
import { fastTierNodes, type NodeName } from "@/graphs/nodeNames";
import { logger } from "@/types/lib/logger";
import { isConfigured } from "@/app/config/features.config";
import { saveAgentOutput } from "@/repositories/outputs.repository";
import { searchTavily } from "@/setups/webSearch/tavily.setup";

export const AgentResponseSchema = z.object({
  title: z.string(), markdown: z.string(), structured: z.unknown().optional(),
  flags: AgentOutputSchema.shape.flags.default([]), sources: z.array(z.string()).default([]),
});
export type AgentResponse = z.infer<typeof AgentResponseSchema>;

export function buildAgentSystemPrompt(nodeId: NodeName, specialty: string): string {
  return [
    `You are the ${nodeId} agent in Manan AI.`,
    specialty,
    "Use only the provided verbatim transcript and retrieved context. Never invent details or silently translate transcript text.",
    "Write 'Not mentioned' for requested information that is absent. Preserve names, technical terms, and quoted phrases.",
    "Write generated content in the requested output language. Flag uncertain medicine names, dosages, dates, and numbers with a verify flag.",
    "Honor manager feedback when supplied. Return concise, useful markdown and valid structured data when relevant.",
  ].join("\n\n");
}

export async function invokeAgent(nodeId: NodeName, specialty: string, state: MainStateType, structuredSchema?: z.ZodType): Promise<AgentResponse> {
  const tier = fastTierNodes.has(nodeId) ? "fast" : "smart";
  const system = buildAgentSystemPrompt(nodeId, specialty);
  const feedback = state.managerFeedback[state.category ?? ""];
  const responseSchema = structuredSchema ? AgentResponseSchema.extend({ structured: structuredSchema }) : AgentResponseSchema;
  const promptData = {
    transcript: state.transcript.text,
    transcriptQuality: state.transcript.quality ?? null,
    transcriptFlags: state.flags,
    transcriptLanguage: state.transcript.language ?? "unknown",
    outputLanguage: state.outputLanguage,
    retrievedContext: state.retrievedContext.map((entry) => ({ title: entry.title, markdown: entry.markdown })),
    priorOutputs: Object.values(state.agentOutputs).map(({ nodeId: sourceNode, title, markdown }) => ({ nodeId: sourceNode, title, markdown })),
    managerFeedback: feedback ?? "",
    subCategory: state.subCategory ?? null,
  };
  try {
    return await invokeModelWithFallback(tier, async (model) => responseSchema.parse(await model.withStructuredOutput(responseSchema).invoke([
      new SystemMessage(system),
      new HumanMessage(JSON.stringify(promptData)),
    ])));
  } catch (error) {
    logger.error("Agent model call failed", { nodeId, message: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

export async function executeAgentNode(nodeId: NodeName, specialty: string, state: MainStateType, structuredSchema?: z.ZodType): Promise<AgentNodeResult> {
  const output = await invokeAgent(nodeId, specialty, state, structuredSchema);
  const attempt = (state.retryCount[state.category ?? ""] ?? 0) + 1;
  const record = AgentOutputSchema.parse({ ...output, nodeId, language: state.outputLanguage, attempt });
  await saveAgentOutput({ userId: state.userId, conversationId: state.conversationId, runId: state.runId, category: state.category, output: record });
  return { agentOutputs: { [nodeId]: record } };
}

/** Mark a terminal graph node complete after its output has been persisted. */
export async function executeFinalAgentNode(nodeId: NodeName, specialty: string, state: MainStateType, structuredSchema?: z.ZodType): Promise<AgentNodeResult> {
  const result = await executeAgentNode(nodeId, specialty, state, structuredSchema);
  return { ...result, status: state.status === "needs_review" ? "needs_review" : "completed" };
}

export async function executeResearchNode(nodeId: NodeName, specialty: string, state: MainStateType, includeDomains: string[] = []): Promise<AgentNodeResult> {
  let results: Awaited<ReturnType<typeof searchTavily>> = [];
  let unavailable = false;
  try { results = await searchTavily(`${specialty}\nConversation topics: ${state.transcript.text}`, includeDomains); }
  catch (error) {
    unavailable = true;
    logger.warn("Tavily research unavailable", { nodeId, message: error instanceof Error ? error.message : String(error) });
  }
  const researchContext: AgentOutput[] = results.map((result, index) => ({
    nodeId: `${nodeId}:source:${index}`, title: result.title, markdown: `${result.url}\n\n${result.content}`, language: state.outputLanguage, flags: [], sources: [result.url], attempt: 1,
  }));
  const workingState = { ...state, retrievedContext: [...state.retrievedContext, ...researchContext] };
  const response = await invokeAgent(nodeId, `${specialty}\nUse the supplied Tavily results for external claims. If there are no results, say research is unavailable and provide no external claims.`, workingState);
  const attempt = (state.retryCount[state.category ?? ""] ?? 0) + 1;
  const tavilyMissing = !isConfigured("tavily");
  const flags = [...response.flags, ...(unavailable ? [{ type: "research_unavailable" as const, text: tavilyMissing ? "Tavily API key not set" : "External research could not be retrieved", reason: tavilyMissing ? "Tavily API key not set; external research is unavailable." : "Tavily request failed." }] : [])];
  let markdown = response.markdown;
  if (unavailable) markdown = `Research unavailable.\n\n${markdown}`;
  if (nodeId === "medicineResearchAgent" && !markdown.trimEnd().endsWith("Confirm with your doctor or pharmacist.")) markdown = `${markdown.trimEnd()}\n\nConfirm with your doctor or pharmacist.`;
  const output = AgentOutputSchema.parse({ ...response, markdown, nodeId, language: state.outputLanguage, attempt, flags, sources: results.map((result) => result.url) });
  await saveAgentOutput({ userId: state.userId, conversationId: state.conversationId, runId: state.runId, category: state.category, output });
  return { agentOutputs: { [nodeId]: output } };
}
