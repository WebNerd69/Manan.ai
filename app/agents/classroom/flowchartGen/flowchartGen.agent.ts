import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { executeOptionalClassroomAgent } from "@/agents/classroom/optionalClassroomAgent";
import { flowchartGenPrompt } from "./flowchartGen.prompt";
import { FlowchartSchema } from "./flowchartGen.schema";

export function runFlowchartGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeOptionalClassroomAgent("flowchartGenAgent", "Flowchart", flowchartGenPrompt, state, FlowchartSchema, { nodes: [], edges: [] });
}
