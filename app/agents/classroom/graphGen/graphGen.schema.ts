import { z } from "zod";
export { AgentResponseSchema as GraphGenSchema } from "@/agents/shared/runAgent";
export const GraphSchema = z.object({
  status: z.enum(["ready", "skipped"]),
  reason: z.string().max(1_000).optional(),
  xAxisLabel: z.string().max(200).optional(),
  yAxisLabel: z.string().max(200).optional(),
  equation: z.string().max(500).optional(),
  points: z.array(z.object({ x: z.number().finite(), y: z.number().finite(), label: z.string().max(200).optional() })).max(500),
}).superRefine((value, context) => {
  if (value.status === "ready" && value.points.length < 2) context.addIssue({ code: "custom", message: "A chart needs at least two plotted points", path: ["points"] });
  if (value.status === "skipped" && !value.reason?.trim()) context.addIssue({ code: "custom", message: "Explain why a graph was skipped", path: ["reason"] });
});
