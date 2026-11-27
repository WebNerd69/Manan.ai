import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { relatedFormulaDerivationProviderPrompt } from "./relatedFormulaDerivationProvider.prompt";

export function runRelatedFormulaDerivationProvider(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("relatedFormulaDerivationProviderAgent", relatedFormulaDerivationProviderPrompt, state);
}
