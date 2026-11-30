export const frontendNodeIds = [
  "listenerNode", "classifierNode", "classroomContextNode", "workMeetingContextNode", "classroomAgent", "notesGenAgent",
  "classOverviewGenAgent", "lectureSummaryGenAgent", "relatedFormulaDerivationProviderAgent", "importantConceptsExplainerAgent",
  "infographicGeneratorAgent", "mindmapGenAgent", "flashcardGenAgent", "flowchartGenAgent", "graphGenAgent", "resourceGathererAgent",
  "videoResourceResearchAgent", "textResourceResearchAgent", "classroomImportantDatesCollectorAgent", "classroomReminderSetterAgent",
  "classroomManagerAgent", "classroomMdMergerContextGenAgent", "summarySynthesizerAgent", "workMeetingAgent", "meetingSummarizerAgent",
  "toDoListGenAgent", "workMeetingTechResearcherAgent", "workMeetingImportantDatesCollectorAgent", "workMeetingReminderSetterAgent",
  "workMeetingManagerAgent", "workMeetingMdMergerContextGenAgent", "brainstormingAgent", "summaryGenAgent", "brainstormingTechResearcherAgent",
  "similarProductsResearcherAgent", "suggestionAgent", "brainstormingManagerAgent", "brainstormingMdMergerContextGenAgent",
  "dayToDayClassifierAgent", "summarizerAgent", "noteTakerAgent", "medicineResearchAgent", "dayToDaySummaryGenAgent", "thingsToRememberAgent", "listMakerAgent", "dayToDayManagerAgent",
  "dayToDayMdMergerContextGenAgent",
] as const;

export type FrontendNodeId = (typeof frontendNodeIds)[number];
export type NodeLabel = { label: string; group: "transcript" | "classification" | "classroom" | "work meeting" | "brainstorming" | "day to day"; description: string };

function labelFromId(nodeId: string): string {
  return nodeId.replace(/Agent$/u, "").replace(/Node$/u, "").replace(/([a-z0-9])([A-Z])/gu, "$1 $2").replace(/^./u, (letter) => letter.toUpperCase());
}

function groupFromId(nodeId: string): NodeLabel["group"] {
  if (nodeId === "listenerNode") return "transcript";
  if (nodeId === "classifierNode") return "classification";
  if (nodeId.startsWith("workMeeting") || nodeId === "meetingSummarizerAgent" || nodeId === "toDoListGenAgent") return "work meeting";
  if (nodeId.startsWith("brainstorming") || nodeId === "summaryGenAgent" || nodeId === "similarProductsResearcherAgent" || nodeId === "suggestionAgent") return "brainstorming";
  if (nodeId.startsWith("dayToDay") || ["summarizerAgent", "noteTakerAgent", "medicineResearchAgent", "thingsToRememberAgent", "listMakerAgent"].includes(nodeId)) return "day to day";
  return "classroom";
}

export const nodeLabels: Record<FrontendNodeId, NodeLabel> = Object.fromEntries(frontendNodeIds.map((nodeId) => {
  const label = labelFromId(nodeId);
  const friendlyLabel = nodeId === "dayToDaySummaryGenAgent" ? "Day summary" : nodeId === "thingsToRememberAgent" ? "Things to remember" : label;
  return [nodeId, { label: friendlyLabel, group: groupFromId(nodeId), description: `Runs the ${friendlyLabel.toLowerCase()} stage of the conversation workflow.` }];
})) as Record<FrontendNodeId, NodeLabel>;
