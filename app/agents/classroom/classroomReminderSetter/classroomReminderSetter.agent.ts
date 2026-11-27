import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { classroomReminderSetterPrompt } from "./classroomReminderSetter.prompt";

export function runClassroomReminderSetter(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("classroomReminderSetterAgent", classroomReminderSetterPrompt, state);
}
