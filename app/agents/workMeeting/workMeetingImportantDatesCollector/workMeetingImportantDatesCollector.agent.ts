import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { workMeetingImportantDatesCollectorPrompt } from "./workMeetingImportantDatesCollector.prompt";

export function runWorkMeetingImportantDatesCollector(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("workMeetingImportantDatesCollectorAgent", workMeetingImportantDatesCollectorPrompt, state);
}
