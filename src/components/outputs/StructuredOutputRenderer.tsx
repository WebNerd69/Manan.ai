"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { MarkdownView } from "./MarkdownView";
import { FlashcardDeck } from "./classroom/FlashcardDeck";
import { getStructuredOutputKind } from "@src/lib/outputRegistry";
import { FlashcardDeckSchema, FlowchartSchema, GraphSchema, MindmapSchema } from "@src/types/structuredOutputs";
import { MarkdownSections } from "./MarkdownSections";
import { ResourceList } from "./ResourceList";
import { ThingsToRememberRenderer } from "./dayToDay/ThingsToRememberRenderer";
import { BrainstormingResearchRenderer } from "./brainstorming/BrainstormingResearchRenderer";

const sectionCardNodes = new Set([
  "classOverviewGenAgent", "relatedFormulaDerivationProviderAgent", "importantConceptsExplainerAgent", "dayToDaySummaryGenAgent",
  "workMeetingImportantDatesCollectorAgent", "brainstormingTechResearcherAgent", "similarProductsResearcherAgent",
  "suggestionAgent", "summarizerAgent", "noteTakerAgent", "medicineResearchAgent", "listMakerAgent",
]);
const researchNodes = new Set([
  "textResourceResearchAgent", "videoResourceResearchAgent", "workMeetingTechResearcherAgent",
  "medicineResearchAgent",
]);

const MindmapCanvas = dynamic(() => import("./classroom/GraphCanvas").then((module) => module.MindmapCanvas), { ssr: false, loading: () => <div className="h-72 animate-pulse rounded-lg bg-muted"/> });
const FlowchartCanvas = dynamic(() => import("./classroom/GraphCanvas").then((module) => module.FlowchartCanvas), { ssr: false, loading: () => <div className="h-72 animate-pulse rounded-lg bg-muted"/> });
const GraphChart = dynamic(() => import("./classroom/GraphChart").then((module) => module.GraphChart), { ssr: false, loading: () => <div className="h-72 animate-pulse rounded-lg bg-muted"/> });

export function StructuredOutputRenderer({ nodeId, structured, markdown, sources = [] }: { nodeId: string; structured: unknown; markdown: string; sources?: string[] }) {
  const kind = getStructuredOutputKind(nodeId);
  let structuredContent: ReactNode | undefined;
  if (kind === "thingsToRemember") structuredContent = <ThingsToRememberRenderer structured={structured}/>;
  if (kind === "brainstormingResearch") structuredContent = <BrainstormingResearchRenderer nodeId={nodeId} structured={structured}/>;
  if (kind === "flashcards") {
    const parsed = FlashcardDeckSchema.safeParse(structured);
    if (parsed.success && parsed.data.cards.length) structuredContent = <FlashcardDeck cards={parsed.data.cards}/>;
  }
  if (!structuredContent && kind === "mindmap") {
    const parsed = MindmapSchema.safeParse(structured);
    if (parsed.success) structuredContent = <div className="space-y-6"><MindmapCanvas root={parsed.data.root}/><details><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Readable outline</summary><MarkdownView markdown={markdown}/></details></div>;
  }
  if (!structuredContent && kind === "flowchart") {
    const parsed = FlowchartSchema.safeParse(structured);
    if (parsed.success) {
      if (parsed.data.status === "skipped") structuredContent = <div><p className="mb-4 rounded-md bg-muted p-4 text-sm">Not needed for this lecture. {parsed.data.reason}</p><MarkdownView markdown={markdown}/></div>;
      else structuredContent = <div className="space-y-6"><FlowchartCanvas value={parsed.data}/><details><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Readable explanation</summary><MarkdownView markdown={markdown}/></details></div>;
    }
  }
  if (!structuredContent && kind === "graph") {
    const parsed = GraphSchema.safeParse(structured);
    if (parsed.success) {
      if (parsed.data.status === "skipped") structuredContent = <div><p className="mb-4 rounded-md bg-muted p-4 text-sm">Not needed for this lecture. {parsed.data.reason}</p><MarkdownView markdown={markdown}/></div>;
      else structuredContent = <div className="space-y-6"><GraphChart value={parsed.data}/><details><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Agent notes</summary><MarkdownView markdown={markdown}/></details></div>;
    }
  }
  const fallback = sectionCardNodes.has(nodeId) ? <MarkdownSections markdown={markdown}/> : <MarkdownView markdown={markdown}/>;
  const content = structuredContent ?? fallback;
  return <>{content}{researchNodes.has(nodeId) && <ResourceList sources={sources}/>}</>;
}
