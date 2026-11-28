// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach } from "vitest";
import { describe, expect, it } from "vitest";
import { RunProgress } from "./RunProgress";

afterEach(cleanup);

describe("RunProgress", () => {
  it("shows current activity, staged progress, retry attempts, and grouped queued nodes", () => {
    render(<RunProgress category="brainstorming" awaitingCategory={false} completed={false} events={[
      { type: "graph:node-status", payload: { node: "listenerNode", status: "completed", attempt: 1 } },
      { type: "graph:node-status", payload: { node: "classifierNode", status: "completed", attempt: 1 } },
      { type: "classification:result", payload: { category: "brainstorming", confidence: 0.9, message: { text: "Looks like Brainstorming", tone: "info" } } },
      { type: "graph:node-status", payload: { node: "summaryGenAgent", status: "retrying", attempt: 2 } },
    ]}/>);

    expect(screen.getByText("Summary Gen is working")).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Processing progress" }).getAttribute("aria-valuenow")).toBe("50");
    expect(screen.getByText("Improving result · attempt 2")).toBeTruthy();
    expect(screen.getByRole("region", { name: "brainstorming workflow steps" })).toBeTruthy();
    expect(screen.getAllByText("Queued").length).toBeGreaterThan(0);
  });

  it("marks a category interrupt as a user action", () => {
    render(<RunProgress events={[]} awaitingCategory completed={false}/>);
    expect(screen.getByText("Choose a category to continue")).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Processing progress" }).getAttribute("aria-valuenow")).toBe("0");
  });
});
