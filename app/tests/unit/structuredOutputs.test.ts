import { describe, expect, it } from "vitest";
import { FlashcardDeckSchema } from "@/agents/classroom/flashcardGen/flashcardGen.schema";
import { MindmapSchema } from "@/agents/classroom/mindmapGen/mindmapGen.schema";
import { FlowchartSchema } from "@/agents/classroom/flowchartGen/flowchartGen.schema";
import { GraphSchema } from "@/agents/classroom/graphGen/graphGen.schema";

describe("structured classroom output contracts", () => {
  it("validates bounded flashcards and nested mind maps", () => {
    expect(FlashcardDeckSchema.safeParse({ cards: [{ topic: "Circuits", question: "What is voltage?", answer: "Potential difference" }] }).success).toBe(true);
    expect(MindmapSchema.safeParse({ root: { label: "Circuits", children: [{ label: "Voltage", children: [] }] } }).success).toBe(true);
  });

  it("rejects disconnected flowchart references and incomplete graph data", () => {
    expect(FlowchartSchema.safeParse({ status: "ready", nodes: [{ id: "a", label: "Start" }, { id: "b", label: "End" }], edges: [{ source: "a", target: "missing" }] }).success).toBe(false);
    expect(GraphSchema.safeParse({ status: "ready", points: [{ x: 1, y: 2 }] }).success).toBe(false);
  });
});
