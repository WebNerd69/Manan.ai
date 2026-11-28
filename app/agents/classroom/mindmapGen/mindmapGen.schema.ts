import { z } from "zod";
export { AgentResponseSchema as MindmapGenSchema } from "@/agents/shared/runAgent";
export type MindmapNode = { label: string; description?: string; children: MindmapNode[] };
export const MindmapNodeSchema: z.ZodType<MindmapNode> = z.lazy(() => z.object({
  label: z.string().min(1).max(200),
  description: z.string().max(1_000).optional(),
  children: z.array(MindmapNodeSchema).max(30),
}));
export const MindmapSchema = z.object({ root: MindmapNodeSchema });
