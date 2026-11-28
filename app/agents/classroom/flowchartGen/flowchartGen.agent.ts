import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { flowchartGenPrompt } from "./flowchartGen.prompt";
import { FlowchartSchema } from "./flowchartGen.schema";

export function runFlowchartGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("flowchartGenAgent", flowchartGenPrompt, state, FlowchartSchema);
}
