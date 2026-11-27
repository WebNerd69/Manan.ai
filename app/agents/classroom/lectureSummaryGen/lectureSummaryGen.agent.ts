import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { lectureSummaryGenPrompt } from "./lectureSummaryGen.prompt";

export function runLectureSummaryGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("lectureSummaryGenAgent", lectureSummaryGenPrompt, state);
}
