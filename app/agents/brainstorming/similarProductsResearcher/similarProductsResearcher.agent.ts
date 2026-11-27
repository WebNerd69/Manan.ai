import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { similarProductsResearcherPrompt } from "./similarProductsResearcher.prompt";

export function runSimilarProductsResearcher(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("similarProductsResearcherAgent", similarProductsResearcherPrompt, state);
}
