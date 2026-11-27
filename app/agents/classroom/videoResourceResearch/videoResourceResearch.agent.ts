import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { videoResourceResearchPrompt } from "./videoResourceResearch.prompt";

export function runVideoResourceResearch(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("videoResourceResearchAgent", videoResourceResearchPrompt, state);
}
