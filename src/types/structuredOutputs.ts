import { z } from "zod";

export const FlashcardDeckSchema = z.object({ cards: z.array(z.object({ topic: z.string().min(1), question: z.string().min(1), answer: z.string().min(1) })) });
export type ClientMindmapNode = { label: string; description?: string; children: ClientMindmapNode[] };
export const MindmapNodeSchema: z.ZodType<ClientMindmapNode> = z.lazy(() => z.object({
  label: z.string(), description: z.string().optional(), children: z.array(MindmapNodeSchema),
}));
export const MindmapSchema = z.object({ root: MindmapNodeSchema });
export const FlowchartSchema = z.object({ status: z.enum(["ready", "skipped"]), reason: z.string().optional(), nodes: z.array(z.object({ id: z.string(), label: z.string(), detail: z.string().optional(), kind: z.enum(["start", "step", "decision", "end"]).optional() })), edges: z.array(z.object({ source: z.string(), target: z.string(), label: z.string().optional() })) });
export const GraphSchema = z.object({ status: z.enum(["ready", "skipped"]), reason: z.string().optional(), xAxisLabel: z.string().optional(), yAxisLabel: z.string().optional(), equation: z.string().optional(), points: z.array(z.object({ x: z.number(), y: z.number(), label: z.string().optional() })) });
export type ClientFlowchart = z.infer<typeof FlowchartSchema>;
export type ClientGraph = z.infer<typeof GraphSchema>;
