import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { brainstormingTechResearcherPrompt } from "./brainstormingTechResearcher.prompt";

export function runBrainstormingTechResearcher(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("brainstormingTechResearcherAgent", brainstormingTechResearcherPrompt, state);
}
