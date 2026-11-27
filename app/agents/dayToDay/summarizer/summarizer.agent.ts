import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { summarizerPrompt } from "./summarizer.prompt";

export function runSummarizer(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("summarizerAgent", summarizerPrompt, state);
}
