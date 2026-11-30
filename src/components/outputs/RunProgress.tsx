"use client";

import { useMemo } from "react";
import { Check, Circle, LoaderCircle, RotateCw } from "lucide-react";
import { Card, CardContent } from "@src/components/ui/card";
import { nodeLabels, type FrontendNodeId, type NodeLabel } from "@src/lib/nodeLabels";
import type { RunClientEvent } from "@src/hooks/useRunStream";

type NodeState = { status: "started" | "completed" | "retrying" | "failed"; attempt: number; activity?: string };
type StageState = "queued" | "running" | "completed" | "needs_input";
type Stage = { label: string; state: StageState };

const categoryGroup: Record<string, NodeLabel["group"]> = {
  classroom: "classroom", workMeeting: "work meeting", brainstorming: "brainstorming", dayToDay: "day to day",
};
const contextNode: Record<string, string> = { classroom: "classroomContextNode", workMeeting: "workMeetingContextNode" };
const mergeNodePattern = /(?:MdMergerContextGenAgent|summarySynthesizerAgent)$/u;

function stateFor(nodeId: string, states: Map<string, NodeState>): StageState {
  const state = states.get(nodeId);
  if (!state) return "queued";
  if (state.status === "completed") return "completed";
  return "running";
}

function stageState(ids: string[], states: Map<string, NodeState>): StageState {
  if (ids.some((id) => states.get(id)?.status === "started" || states.get(id)?.status === "retrying")) return "running";
  if (ids.some((id) => states.get(id)?.status === "completed")) return "completed";
  return "queued";
}

function allStageState(ids: string[], states: Map<string, NodeState>): StageState {
  if (ids.length > 0 && ids.every((id) => states.get(id)?.status === "completed")) return "completed";
  if (ids.some((id) => states.get(id)?.status === "started" || states.get(id)?.status === "retrying" || states.get(id)?.status === "completed")) return "running";
  return "queued";
}

function StageIcon({ state }: { state: StageState }) {
  if (state === "completed") return <Check className="size-4 text-emerald-600" aria-hidden="true" />;
  if (state === "running") return <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden="true" />;
  if (state === "needs_input") return <Circle className="size-4 text-blue-600" aria-hidden="true" />;
  return <Circle className="size-4 text-muted-foreground" aria-hidden="true" />;
}

function labelForStatus(status: string, attempt: number) {
  if (status === "started") return "In progress";
  if (status === "retrying") return `Improving result · attempt ${attempt}`;
  if (status === "completed") return "Done";
  if (status === "failed") return "Failed";
  return "Queued";
}

export function RunProgress({ events, category, awaitingCategory, completed, runStatus }: { events: RunClientEvent[]; category?: string; awaitingCategory: boolean; completed: boolean; runStatus?: "completed" | "needs_review" | "insufficient_transcript" }) {
  const { currentActivity, nodeStates, groupedNodes, stages } = useMemo(() => {
    const states = new Map<string, NodeState>();
    let activeNode: string | undefined;
    let latestResearchActivity: { node: string; activity: string } | undefined;
    let detectedCategory = category;
    for (const event of events) {
      if (event.type === "graph:node-status") {
        states.set(event.payload.node, { status: event.payload.status, attempt: event.payload.attempt });
        activeNode = event.payload.status === "started" || event.payload.status === "retrying" ? event.payload.node : activeNode === event.payload.node ? undefined : activeNode;
      } else if (event.type === "research:progress") {
        latestResearchActivity = { node: event.payload.node, activity: event.payload.activity };
        const current = states.get(event.payload.node);
        states.set(event.payload.node, { status: current?.status ?? "started", attempt: current?.attempt ?? 1, activity: event.payload.activity });
      } else if (event.type === "classification:result") detectedCategory = event.payload.category;
    }

    const transcript = stateFor("listenerNode", states);
    const classify = awaitingCategory ? "needs_input" : (category || detectedCategory || completed) ? "completed" : stateFor("classifierNode", states);
    const contextId = detectedCategory ? contextNode[detectedCategory] : undefined;
    const context = contextId ? stateFor(contextId, states) : detectedCategory ? "completed" : "queued";
    const group = detectedCategory ? categoryGroup[detectedCategory] : undefined;
    const branchIds = group ? Object.keys(nodeLabels).filter((id) => nodeLabels[id as FrontendNodeId].group === group) : [];
    const mergeIds = branchIds.filter((id) => mergeNodePattern.test(id));
    const branchWorkIds = branchIds.filter((id) => !mergeNodePattern.test(id));
    const pipeline = completed && detectedCategory ? "completed" : stageState(branchWorkIds, states);
    const merge = completed && detectedCategory ? "completed" : allStageState(mergeIds, states);
    const saved: StageState = completed ? "completed" : "queued";
    const stageList: Stage[] = [
      { label: "Transcript quality", state: completed ? "completed" : transcript },
      { label: "Classify", state: classify },
      { label: "Context", state: completed ? "completed" : context },
      { label: "Category pipeline", state: pipeline },
      { label: "Merge", state: merge },
      { label: "Saved", state: saved },
    ];
    if (awaitingCategory) stageList[1] = { label: "Choose category", state: "needs_input" };
    const focused = activeNode ? nodeLabels[activeNode as FrontendNodeId]?.label : undefined;
    const failed = events.some((event) => event.type === "error") || [...states.values()].some((state) => state.status === "failed");
    const completedMessage = runStatus === "needs_review" ? "Finished · needs review" : runStatus === "insufficient_transcript" ? "Not enough speech to process" : "Saved to your knowledge base";
    const liveResearch = activeNode && latestResearchActivity?.node === activeNode ? latestResearchActivity.activity : undefined;
    const activity = completed ? completedMessage : awaitingCategory ? "Choose a category to continue" : failed ? "Run failed. Review the failed step and retry." : liveResearch ?? (focused ? `${focused} is working` : stageList.find((stage) => stage.state === "running")?.label ?? "Waiting for the next stage");

    const relevantNodeIds = Object.keys(nodeLabels).filter((id) => {
      const nodeGroup = nodeLabels[id as FrontendNodeId].group;
      return nodeGroup === "transcript" || nodeGroup === "classification" || !group || nodeGroup === group;
    });
    const nodes = relevantNodeIds.map((id) => ({ id, label: nodeLabels[id as FrontendNodeId], state: states.get(id) }));
    const groupedNodes = nodes.reduce<Record<string, typeof nodes>>((groups, node) => {
      (groups[node.label.group] ??= []).push(node);
      return groups;
    }, {});
    return { currentActivity: activity, nodeStates: nodes, groupedNodes, stages: stageList };
  }, [awaitingCategory, category, completed, events, runStatus]);

  const completedStages = stages.filter((stage) => stage.state === "completed").length;
  const progress = Math.round((completedStages / stages.length) * 100);

  return <div className="mt-5 space-y-4">
    <section aria-label="Run progress" className="rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-medium">{currentActivity}</p><p className="mt-1 text-xs text-muted-foreground">{completedStages} of {stages.length} stages complete</p></div><span className="text-xs tabular-nums text-muted-foreground">{progress}%</span></div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Processing progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${progress}%` }} /></div>
      <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{stages.map((stage) => <li key={stage.label} className="flex min-h-10 items-center gap-2 text-xs"><StageIcon state={stage.state}/><span className={stage.state === "queued" ? "text-muted-foreground" : ""}>{stage.label}</span></li>)}</ol>
    </section>
    <details className="rounded-lg border">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-4 text-sm font-medium"><RotateCw className="size-4"/>Workflow steps <span className="font-normal text-muted-foreground">({nodeStates.length})</span></summary>
      <div className="grid gap-4 border-t p-4 sm:grid-cols-2 xl:grid-cols-3">
        {Object.entries(groupedNodes).map(([group, nodes]) => <section key={group} aria-label={`${group} workflow steps`}>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group}</h3>
          <ul className="space-y-1">{nodes.map(({ id, label, state }) => <li key={id} title={label.description} className="flex min-h-9 items-center justify-between gap-2 rounded-md px-2 py-1 text-xs hover:bg-muted/60"><span className="min-w-0"><span className="block truncate">{label.label}</span>{state?.activity && state.status !== "completed" && <span className="block truncate text-muted-foreground">{state.activity}</span>}</span><span className={`shrink-0 ${state?.status === "failed" ? "text-destructive" : "text-muted-foreground"}`}>{state ? labelForStatus(state.status, state.attempt) : "Queued"}</span></li>)}</ul>
        </section>)}
      </div>
    </details>
  </div>;
}
