import { Annotation, END, getWriter, START, StateGraph } from "@langchain/langgraph";
import { describe, expect, it } from "vitest";

describe("LangGraph custom progress stream", () => {
  it("makes getWriter events available alongside debug node events", async () => {
    const state = Annotation.Root({ value: Annotation<string>({ value: (_current, update) => update, default: () => "" }) });
    const graph = new StateGraph(state)
      .addNode("node", () => { getWriter()?.({ type: "research:progress", node: "node", activity: "Searching (1 of 1 queries)" }); return { value: "done" }; })
      .addEdge(START, "node").addEdge("node", END).compile();
    const events: Array<[string, unknown]> = [];
    for await (const event of await graph.stream({}, { streamMode: ["debug", "custom"] })) events.push(event as [string, unknown]);
    expect(events.some(([mode, value]) => mode === "custom" && (value as { type?: string }).type === "research:progress")).toBe(true);
    expect(events.some(([mode, value]) => mode === "debug" && (value as { type?: string }).type === "task_result")).toBe(true);
  });
});
