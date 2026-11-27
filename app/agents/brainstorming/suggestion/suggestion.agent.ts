import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { suggestionPrompt } from "./suggestion.prompt";

export function runSuggestion(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("suggestionAgent", suggestionPrompt, state);
}
