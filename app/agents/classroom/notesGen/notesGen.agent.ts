import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { notesGenPrompt } from "./notesGen.prompt";

export function runNotesGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("notesGenAgent", notesGenPrompt, state);
}
