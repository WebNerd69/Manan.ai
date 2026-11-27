import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { dayToDayMdMergerContextGenPrompt } from "./dayToDayMdMergerContextGen.prompt";

export function runDayToDayMdMergerContextGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("dayToDayMdMergerContextGenAgent", dayToDayMdMergerContextGenPrompt, state);
}
