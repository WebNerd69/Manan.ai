import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { medicineResearchPrompt } from "./medicineResearch.prompt";

export function runMedicineResearch(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("medicineResearchAgent", medicineResearchPrompt, state);
}
