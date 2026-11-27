import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { workMeetingContextPrompt } from "./workMeetingContext.prompt";

export function runWorkMeetingContext(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("workMeetingContextNode", workMeetingContextPrompt, state);
}
