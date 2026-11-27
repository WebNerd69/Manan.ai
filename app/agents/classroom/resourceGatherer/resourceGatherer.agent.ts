import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { resourceGathererPrompt } from "./resourceGatherer.prompt";

export function runResourceGatherer(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("resourceGathererAgent", resourceGathererPrompt, state);
}
