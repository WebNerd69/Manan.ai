import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { meetingSummarizerPrompt } from "./meetingSummarizer.prompt";

export function runMeetingSummarizer(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("meetingSummarizerAgent", meetingSummarizerPrompt, state);
}
