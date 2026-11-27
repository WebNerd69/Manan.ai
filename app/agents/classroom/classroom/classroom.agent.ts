import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { classroomPrompt } from "./classroom.prompt";

export function runClassroom(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("classroomAgent", classroomPrompt, state);
}
