import { executeFinalAgentNode } from "@/agents/shared/runAgent";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { classroomMdMergerContextGenPrompt } from "./classroomMdMergerContextGen.prompt";

export function runClassroomMdMergerContextGen(state: MainStateType): Promise<AgentNodeResult> {
  return executeFinalAgentNode("classroomMdMergerContextGenAgent", classroomMdMergerContextGenPrompt, state);
}
