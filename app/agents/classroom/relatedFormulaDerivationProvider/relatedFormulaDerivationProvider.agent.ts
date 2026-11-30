import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { executeOptionalClassroomAgent } from "@/agents/classroom/optionalClassroomAgent";
import { relatedFormulaDerivationProviderPrompt } from "./relatedFormulaDerivationProvider.prompt";

export function runRelatedFormulaDerivationProvider(state: MainStateType): Promise<AgentNodeResult> {
  return executeOptionalClassroomAgent("relatedFormulaDerivationProviderAgent", "Formula derivation", relatedFormulaDerivationProviderPrompt, state);
}
