"use client";

import { useMemo } from "react";
import dagre from "@dagrejs/dagre";
import { Background, Controls, ReactFlow, type Edge, type Node } from "@xyflow/react";
import type { ClientFlowchart, ClientMindmapNode } from "@src/types/structuredOutputs";

type TopicNode = { id: string; label: string; detail?: string; kind?: "start" | "step" | "decision" | "end" };
type TopicEdge = { source: string; target: string; label?: string };
function positionGraph(inputNodes: TopicNode[], inputEdges: TopicEdge[]) {
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({ rankdir: "LR", ranksep: 70, nodesep: 32, marginx: 24, marginy: 24 });
  for (const node of inputNodes) graph.setNode(node.id, { width: 190, height: node.detail ? 86 : 64 });
  for (const edge of inputEdges) graph.setEdge(edge.source, edge.target);
  dagre.layout(graph);
  const nodes: Node[] = inputNodes.map((node) => {
    const point = graph.node(node.id) as { x: number; y: number };
    return { id: node.id, position: { x: point.x - 95, y: point.y - (node.detail ? 43 : 32) }, data: { label: <div className="max-w-44 whitespace-normal text-center"><p className="font-medium">{node.label}</p>{node.detail && <p className="mt-1 text-xs text-muted-foreground">{node.detail}</p>}</div> }, type: "default" };
  });
  const edges: Edge[] = inputEdges.map((edge, index) => ({ id: `${edge.source}-${edge.target}-${index}`, source: edge.source, target: edge.target, label: edge.label, animated: false, style: { stroke: "hsl(var(--primary))", strokeWidth: 1.5 } }));
  return { nodes, edges };
}

function FlowCanvas({ nodes, edges, label }: { nodes: TopicNode[]; edges: TopicEdge[]; label: string }) {
  const layout = useMemo(() => positionGraph(nodes, edges), [nodes, edges]);
  return <>
    <div className="hidden h-[min(65vh,600px)] min-h-96 overflow-hidden rounded-lg border md:block" aria-label={label}>
      <ReactFlow nodes={layout.nodes} edges={layout.edges} fitView fitViewOptions={{ padding: 0.2 }} nodesDraggable={false} nodesConnectable={false} elementsSelectable zoomOnDoubleClick={false} aria-label={label}><Background/><Controls/></ReactFlow>
    </div>
    <ol className="space-y-2 md:hidden" aria-label={`${label} list`}>{nodes.map((node, index) => <li key={node.id} className="rounded-lg border p-3"><div className="flex items-start gap-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs">{index + 1}</span><div><p className="text-sm font-medium">{node.label}</p>{node.detail && <p className="mt-1 text-xs text-muted-foreground">{node.detail}</p>}{edges.filter((edge) => edge.source === node.id).map((edge) => <p key={`${edge.source}-${edge.target}`} className="mt-2 text-xs text-primary">↓ {edge.label ? `${edge.label} · ` : ""}{nodes.find((target) => target.id === edge.target)?.label}</p>)}</div></div></li>)}</ol>
  </>;
}

function flattenMindmap(root: ClientMindmapNode) {
  const nodes: TopicNode[] = [];
  const edges: TopicEdge[] = [];
  let nextId = 0;
  const walk = (value: ClientMindmapNode, parent?: string) => {
    const id = `topic-${nextId++}`;
    nodes.push({ id, label: value.label, detail: value.description });
    if (parent) edges.push({ source: parent, target: id });
    value.children.forEach((child) => walk(child, id));
  };
  walk(root);
  return { nodes, edges };
}

export function MindmapCanvas({ root }: { root: ClientMindmapNode }) {
  const graph = useMemo(() => flattenMindmap(root), [root]);
  return <div><p className="mb-4 text-sm text-muted-foreground">Explore the topic branches on larger screens. On a phone, use the nested outline.</p><FlowCanvas nodes={graph.nodes} edges={graph.edges} label="Lecture mind map"/></div>;
}

export function FlowchartCanvas({ value }: { value: ClientFlowchart }) {
  const nodes: TopicNode[] = value.nodes.map((node) => ({ id: node.id, label: node.label, detail: node.detail, kind: node.kind }));
  return <FlowCanvas nodes={nodes} edges={value.edges} label="Lecture flowchart"/>;
}
