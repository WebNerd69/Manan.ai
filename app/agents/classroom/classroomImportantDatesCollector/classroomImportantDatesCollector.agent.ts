import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { classroomImportantDatesCollectorPrompt } from "./classroomImportantDatesCollector.prompt";

export function runClassroomImportantDatesCollector(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("classroomImportantDatesCollectorAgent", classroomImportantDatesCollectorPrompt, state);
}
