import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { brainstormingPrompt } from "./brainstorming.prompt";

export function runBrainstorming(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("brainstormingAgent", brainstormingPrompt, state);
}
