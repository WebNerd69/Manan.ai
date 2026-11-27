import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { workMeetingManagerPrompt } from "./workMeetingManager.prompt";

export function runWorkMeetingManager(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("workMeetingManagerAgent", workMeetingManagerPrompt, state);
}
