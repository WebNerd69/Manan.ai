import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { workMeetingPrompt } from "./workMeeting.prompt";

export function runWorkMeeting(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("workMeetingAgent", workMeetingPrompt, state);
}
