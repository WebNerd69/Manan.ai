import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { workMeetingTechResearcherPrompt } from "./workMeetingTechResearcher.prompt";

export function runWorkMeetingTechResearcher(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("workMeetingTechResearcherAgent", workMeetingTechResearcherPrompt, state);
}
