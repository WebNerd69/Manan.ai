import { executeFinalAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { workMeetingMdMergerContextGenPrompt } from "./workMeetingMdMergerContextGen.prompt";

export function runWorkMeetingMdMergerContextGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeFinalAgentNode("workMeetingMdMergerContextGenAgent", workMeetingMdMergerContextGenPrompt, state);
}
