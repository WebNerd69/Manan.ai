import { z } from "zod";
import { AgentResponseSchema } from "@/agents/shared/runAgent";

export const NoteTakerStructuredSchema = z.object({
  medicines: z.array(z.object({ nameAsHeard: z.string().trim().min(1), sourceQuote: z.string().trim().min(1), timingFromConversation: z.string().optional() })),
  prescribedTests: z.array(z.string()),
});
export const NoteTakerSchema = AgentResponseSchema.extend({ structured: NoteTakerStructuredSchema });
