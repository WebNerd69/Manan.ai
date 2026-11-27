import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { textResourceResearchPrompt } from "./textResourceResearch.prompt";

export function runTextResourceResearch(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("textResourceResearchAgent", textResourceResearchPrompt, state);
}
