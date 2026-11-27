import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { classroomContextPrompt } from "./classroomContext.prompt";

export function runClassroomContext(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("classroomContextNode", classroomContextPrompt, state);
}
