import { z } from "zod";

export const ConversationAgentInputSchema = z.object({
  message: z.string().min(1),
  context: z.array(z.object({ id: z.string(), title: z.string(), conversationId: z.string(), markdown: z.string() })).default([]),
  memory: z.array(z.unknown()),
});
