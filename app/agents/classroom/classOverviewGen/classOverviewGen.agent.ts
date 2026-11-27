import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { classOverviewGenPrompt } from "./classOverviewGen.prompt";

export function runClassOverviewGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("classOverviewGenAgent", classOverviewGenPrompt, state);
}
