import { executeAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { mindmapGenPrompt } from "./mindmapGen.prompt";
import { MindmapSchema } from "./mindmapGen.schema";

export function runMindmapGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeAgentNode("mindmapGenAgent", mindmapGenPrompt, state, MindmapSchema);
}
