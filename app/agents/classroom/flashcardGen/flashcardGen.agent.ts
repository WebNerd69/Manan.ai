import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { flashcardGenPrompt } from "./flashcardGen.prompt";
import { FlashcardDeckSchema } from "./flashcardGen.schema";

export function runFlashcardGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("flashcardGenAgent", flashcardGenPrompt, state, FlashcardDeckSchema);
}
