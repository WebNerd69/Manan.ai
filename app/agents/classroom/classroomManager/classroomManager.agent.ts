import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { classroomManagerPrompt } from "./classroomManager.prompt";

export function runClassroomManager(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("classroomManagerAgent", classroomManagerPrompt, state);
}
