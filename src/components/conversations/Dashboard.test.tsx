// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Dashboard } from "./Dashboard";

vi.mock("@src/components/today/TodayBubble", () => ({ TodayBubble: () => null }));

vi.mock("@src/hooks/useConversations", () => ({
  useConversations: () => ({
    data: [
      { _id: "0123456789abcdef01234567", title: "Ohm lecture", category: "classroom", status: "completed", language: "en", transcript: { text: "Voltage and current" } },
      { _id: "0123456789abcdef01234568", title: "Project sync", category: "workMeeting", status: "running", transcript: { text: "Send the deck" } },
    ], isPending: false, isError: false,
  }),
}));

describe("Dashboard filters", () => {
  it("filters the conversation list by selected category and search text", () => {
    render(<Dashboard />);
    expect(screen.getByText("Ohm lecture")).toBeTruthy();
    expect(screen.getByText("Project sync")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Classroom" }));
    expect(screen.getByText("Ohm lecture")).toBeTruthy();
    expect(screen.queryByText("Project sync")).toBeNull();

    fireEvent.change(screen.getByPlaceholderText("Search conversations"), { target: { value: "voltage" } });
    expect(screen.getByText("Ohm lecture")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Classroom" }).getAttribute("aria-pressed")).toBe("true");
  });
});
