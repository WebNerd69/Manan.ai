import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { noteTakerPrompt } from "./noteTaker.prompt";
import { NoteTakerStructuredSchema } from "./noteTaker.schema";

export function runNoteTaker(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("noteTakerAgent", noteTakerPrompt, state, NoteTakerStructuredSchema);
}
