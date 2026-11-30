import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { executeOptionalClassroomAgent } from "@/agents/classroom/optionalClassroomAgent";
import { flashcardGenPrompt } from "./flashcardGen.prompt";
import { FlashcardDeckModelSchema } from "./flashcardGen.schema";

export function runFlashcardGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeOptionalClassroomAgent("flashcardGenAgent", "Flashcards", flashcardGenPrompt, state, FlashcardDeckModelSchema);
}
