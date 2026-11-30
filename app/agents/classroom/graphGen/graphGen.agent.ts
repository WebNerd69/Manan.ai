import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { executeOptionalClassroomAgent } from "@/agents/classroom/optionalClassroomAgent";
import { graphGenPrompt } from "./graphGen.prompt";
import { GraphSchema } from "./graphGen.schema";

export function runGraphGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeOptionalClassroomAgent("graphGenAgent", "Graph", graphGenPrompt, state, GraphSchema, { points: [] });
}
