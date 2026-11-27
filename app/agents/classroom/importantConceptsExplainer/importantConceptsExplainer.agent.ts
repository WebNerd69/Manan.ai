import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { importantConceptsExplainerPrompt } from "./importantConceptsExplainer.prompt";

export function runImportantConceptsExplainer(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("importantConceptsExplainerAgent", importantConceptsExplainerPrompt, state);
}
