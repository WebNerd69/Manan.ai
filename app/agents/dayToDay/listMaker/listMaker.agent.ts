import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { listMakerPrompt } from "./listMaker.prompt";
import { ListMakerStructuredSchema } from "./listMaker.schema";

export function runListMaker(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("listMakerAgent", listMakerPrompt, state, ListMakerStructuredSchema);
}
