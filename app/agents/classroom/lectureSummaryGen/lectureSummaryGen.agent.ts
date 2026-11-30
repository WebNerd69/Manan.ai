import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { executeOptionalClassroomAgent } from "@/agents/classroom/optionalClassroomAgent";
import { lectureSummaryGenPrompt } from "./lectureSummaryGen.prompt";

export function runLectureSummaryGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeOptionalClassroomAgent("lectureSummaryGenAgent", "Lecture summary", lectureSummaryGenPrompt, state);
}
