import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { brainstormingMdMergerContextGenPrompt } from "./brainstormingMdMergerContextGen.prompt";

export function runBrainstormingMdMergerContextGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("brainstormingMdMergerContextGenAgent", brainstormingMdMergerContextGenPrompt, state);
}
