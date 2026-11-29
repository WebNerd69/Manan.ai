import { z } from "zod";
export { AgentResponseSchema as ListMakerSchema } from "@/agents/shared/runAgent";
export const ListMakerStructuredSchema = z.object({
  items: z.array(z.object({
    text: z.string().min(1).max(500),
    quantity: z.union([z.string().max(100), z.number().nonnegative()]).optional(),
    type: z.enum(["buy", "sell"]),
  })).max(200),
});
