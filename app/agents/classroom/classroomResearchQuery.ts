import type { MainStateType } from "@/graphs/state";

// Keep room for each research agent's instruction in the full Tavily query.
const MAX_CLASSROOM_RESEARCH_CONTEXT_CHARS = 240;

export function withCompactClassroomResearchContext(state: MainStateType): MainStateType {
  const gatheredTopics = state.agentOutputs.resourceGathererAgent?.markdown;
  const source = gatheredTopics?.trim() || state.transcript.text;
  const compact = source
    .replace(/[`*_#>\[\]()]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  const excerpt = compact.slice(0, MAX_CLASSROOM_RESEARCH_CONTEXT_CHARS).replace(/\s+\S*$/u, "").trim();

  return {
    ...state,
    transcript: {
      ...state.transcript,
      // For these research agents, the transcript field is used to form the
      // Tavily query. Their priorOutputs still include the topic preparation.
      text: excerpt || "classroom learning resources for the lecture topic",
    },
  };
}
