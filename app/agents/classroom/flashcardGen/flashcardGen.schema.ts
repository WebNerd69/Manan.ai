import { z } from "zod";
export { AgentResponseSchema as FlashcardGenSchema } from "@/agents/shared/runAgent";
export const FlashcardDeckSchema = z.object({
  cards: z.array(z.object({ topic: z.string().min(1).max(200), question: z.string().min(1).max(2_000), answer: z.string().min(1).max(4_000) })).min(1).max(100),
});

// Gemini's constrained-output backend rejects the bounded string and array
// constraints above as a schema with too many states. Keep its wire schema
// structural; consumers still validate saved decks with FlashcardDeckSchema.
export const FlashcardDeckModelSchema = z.object({
  cards: z.array(z.object({ topic: z.string(), question: z.string(), answer: z.string() })),
});
