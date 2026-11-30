import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { executeOptionalClassroomAgent } from "@/agents/classroom/optionalClassroomAgent";
import { infographicGeneratorPrompt } from "./infographicGenerator.prompt";

export function runInfographicGenerator(state: MainStateType): Promise<AgentNodeResult> {
  return executeOptionalClassroomAgent("infographicGeneratorAgent", "Infographic", infographicGeneratorPrompt, state);
}
