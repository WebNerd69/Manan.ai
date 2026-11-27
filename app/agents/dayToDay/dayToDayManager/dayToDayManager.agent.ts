import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { dayToDayManagerPrompt } from "./dayToDayManager.prompt";

export function runDayToDayManager(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("dayToDayManagerAgent", dayToDayManagerPrompt, state);
}
