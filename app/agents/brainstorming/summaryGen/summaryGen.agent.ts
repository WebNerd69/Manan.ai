import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { summaryGenPrompt } from "./summaryGen.prompt";

export function runSummaryGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("summaryGenAgent", summaryGenPrompt, state);
}
