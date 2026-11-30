import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { executeOptionalClassroomAgent } from "@/agents/classroom/optionalClassroomAgent";
import { importantConceptsExplainerPrompt } from "./importantConceptsExplainer.prompt";

export function runImportantConceptsExplainer(state: MainStateType): Promise<AgentNodeResult> {
  return executeOptionalClassroomAgent("importantConceptsExplainerAgent", "Important concepts", importantConceptsExplainerPrompt, state);
}
