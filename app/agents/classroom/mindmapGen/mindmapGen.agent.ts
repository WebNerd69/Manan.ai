import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { executeOptionalClassroomAgent } from "@/agents/classroom/optionalClassroomAgent";
import { mindmapGenPrompt } from "./mindmapGen.prompt";
import { MindmapSchema } from "./mindmapGen.schema";

export function runMindmapGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeOptionalClassroomAgent("mindmapGenAgent", "Mindmap", mindmapGenPrompt, state, MindmapSchema);
}
