import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { summarySynthesizerPrompt } from "./summarySynthesizer.prompt";

export function runSummarySynthesizer(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("summarySynthesizerAgent", summarySynthesizerPrompt, state);
}
