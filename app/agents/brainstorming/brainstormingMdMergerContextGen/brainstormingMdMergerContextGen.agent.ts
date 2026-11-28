import { executeFinalAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { brainstormingMdMergerContextGenPrompt } from "./brainstormingMdMergerContextGen.prompt";

export function runBrainstormingMdMergerContextGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeFinalAgentNode("brainstormingMdMergerContextGenAgent", brainstormingMdMergerContextGenPrompt, state);
}
