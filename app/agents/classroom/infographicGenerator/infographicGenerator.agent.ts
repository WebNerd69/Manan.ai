import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { infographicGeneratorPrompt } from "./infographicGenerator.prompt";

export function runInfographicGenerator(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("infographicGeneratorAgent", infographicGeneratorPrompt, state);
}
