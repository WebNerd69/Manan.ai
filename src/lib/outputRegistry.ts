export type StructuredOutputKind = "flashcards" | "mindmap" | "flowchart" | "graph" | "markdown";
const outputKinds: Record<string, StructuredOutputKind> = {
  flashcardGenAgent: "flashcards",
  mindmapGenAgent: "mindmap",
  flowchartGenAgent: "flowchart",
  graphGenAgent: "graph",
};
export function getStructuredOutputKind(nodeId: string): StructuredOutputKind {
  return outputKinds[nodeId] ?? "markdown";
}
