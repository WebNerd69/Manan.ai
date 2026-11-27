import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { classifierPrompt } from "./classifier.prompt";

export function runClassifier(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("classifierNode", classifierPrompt, state);
}
