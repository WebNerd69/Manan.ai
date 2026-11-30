import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { executeOptionalClassroomAgent } from "@/agents/classroom/optionalClassroomAgent";
import { classOverviewGenPrompt } from "./classOverviewGen.prompt";

export function runClassOverviewGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeOptionalClassroomAgent("classOverviewGenAgent", "Class overview", classOverviewGenPrompt, state);
}
