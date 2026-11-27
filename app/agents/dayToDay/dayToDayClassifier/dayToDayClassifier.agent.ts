import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { dayToDayClassifierPrompt } from "./dayToDayClassifier.prompt";

export function runDayToDayClassifier(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("dayToDayClassifierAgent", dayToDayClassifierPrompt, state);
}
