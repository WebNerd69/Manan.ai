import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { workMeetingReminderSetterPrompt } from "./workMeetingReminderSetter.prompt";

export function runWorkMeetingReminderSetter(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("workMeetingReminderSetterAgent", workMeetingReminderSetterPrompt, state);
}
