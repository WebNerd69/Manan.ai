import { z } from "zod";
export { AgentResponseSchema as FlowchartGenSchema } from "@/agents/shared/runAgent";
export const FlowchartSchema = z.object({
  status: z.enum(["ready", "skipped"]),
  reason: z.string().max(1_000).optional(),
  nodes: z.array(z.object({ id: z.string().min(1).max(100), label: z.string().min(1).max(300), detail: z.string().max(1_000).optional(), kind: z.enum(["start", "step", "decision", "end"]).optional() })).max(100),
  edges: z.array(z.object({ source: z.string().min(1).max(100), target: z.string().min(1).max(100), label: z.string().max(200).optional() })).max(200),
}).superRefine((value, context) => {
  if (value.status === "ready" && value.nodes.length < 2) context.addIssue({ code: "custom", message: "A flowchart needs at least two nodes", path: ["nodes"] });
  if (value.status === "skipped" && !value.reason?.trim()) context.addIssue({ code: "custom", message: "Explain why the flowchart was skipped", path: ["reason"] });
  const ids = new Set(value.nodes.map((node) => node.id));
  value.edges.forEach((edge, index) => {
    if (!ids.has(edge.source) || !ids.has(edge.target)) context.addIssue({ code: "custom", message: "Edge references an unknown node", path: ["edges", index] });
  });
});
