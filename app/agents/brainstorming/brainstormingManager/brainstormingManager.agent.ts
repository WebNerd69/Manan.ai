import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { brainstormingManagerPrompt } from "./brainstormingManager.prompt";

export function runBrainstormingManager(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("brainstormingManagerAgent", brainstormingManagerPrompt, state);
}
