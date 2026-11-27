import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { toDoListGenPrompt } from "./toDoListGen.prompt";

export function runToDoListGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("toDoListGenAgent", toDoListGenPrompt, state);
}
