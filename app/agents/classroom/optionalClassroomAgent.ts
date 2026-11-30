import type { z } from "zod";
import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import type { NodeName } from "@/graphs/nodeNames";
import { logger } from "@/types/lib/logger";

export async function executeOptionalClassroomAgent(
  nodeId: NodeName,
  title: string,
  specialty: string,
  state: MainStateType,
  schema?: z.ZodType,
  fallbackStructured: unknown = { status: "skipped" },
): Promise<AgentNodeResult> {
  try {
    return await executeAgentNode(nodeId, specialty, state, schema);
  } catch (error) {
    const reason = `${title} generation was skipped because a valid output could not be produced.`;
    logger.warn("Optional classroom generation failed; continuing the workflow", {
      nodeId,
      message: error instanceof Error ? error.message : String(error),
    });
    return {
      agentOutputs: {
        [nodeId]: {
          nodeId,
          title,
          markdown: reason,
          structured: { ...((fallbackStructured && typeof fallbackStructured === "object") ? fallbackStructured as Record<string, unknown> : {}), status: "skipped", reason },
          language: state.outputLanguage,
          flags: [],
          sources: [],
          attempt: (state.retryCount[state.category ?? ""] ?? 0) + 1,
        },
      },
    };
  }
}
