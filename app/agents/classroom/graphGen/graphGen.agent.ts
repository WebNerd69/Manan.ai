import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { graphGenPrompt } from "./graphGen.prompt";
import { GraphSchema } from "./graphGen.schema";

export function runGraphGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("graphGenAgent", graphGenPrompt, state, GraphSchema);
}
