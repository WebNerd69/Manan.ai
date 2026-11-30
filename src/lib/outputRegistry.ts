export type StructuredOutputKind = "flashcards" | "mindmap" | "flowchart" | "graph" | "thingsToRemember" | "brainstormingResearch" | "markdown";
const outputKinds: Record<string, StructuredOutputKind> = {
  flashcardGenAgent: "flashcards",
  mindmapGenAgent: "mindmap",
  flowchartGenAgent: "flowchart",
  graphGenAgent: "graph",
  thingsToRememberAgent: "thingsToRemember",
  dayToDaySummaryGenAgent: "markdown",
  summaryGenAgent: "brainstormingResearch",
  brainstormingTechResearcherAgent: "brainstormingResearch",
  similarProductsResearcherAgent: "brainstormingResearch",
  suggestionAgent: "brainstormingResearch",
};
export function getStructuredOutputKind(nodeId: string): StructuredOutputKind {
  return outputKinds[nodeId] ?? "markdown";
}
