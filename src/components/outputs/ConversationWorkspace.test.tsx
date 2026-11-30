// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({ conversation: undefined as any, outputs: [] as any[] }));
vi.mock("@src/hooks/useConversations", () => ({ useConversation: () => ({ data: fixture.conversation, isPending: false, isError: false }), useOutputs: () => ({ data: fixture.outputs, isPending: false, isError: false }), queryKeys: { conversation: () => [], outputs: () => [] } }));
vi.mock("@src/hooks/useRunStream", () => ({ useRunStream: () => ({ events: [], state: "idle" }) }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn(), setQueryData: vi.fn() }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@src/components/reminders/ConversationReminders", () => ({ ConversationReminders: () => null }));
import { ConversationWorkspace } from "./ConversationWorkspace";

describe("ConversationWorkspace Day-to-Day tabs", () => {
  afterEach(() => { cleanup(); fixture.conversation = undefined; fixture.outputs = []; });
  it("shows Summary, Medicine info, and Things to remember for doctor visits", () => {
    fixture.conversation = { id: "c1", title: "Doctor visit", category: "dayToDay", subCategory: "doctorsAppointment", status: "completed", transcript: { text: "I visited the doctor." } };
    fixture.outputs = [
      { nodeId: "dayToDaySummaryGenAgent", title: "Day summary", category: "dayToDay", markdown: "## What happened\nYou visited.", structured: { whatHappened: "You visited.", whatWasDecidedOrAdvised: "Not mentioned", whatHappensNext: "Not mentioned" }, language: "English", flags: [], sources: [] },
      { nodeId: "thingsToRememberAgent", title: "Things to remember", category: "dayToDay", markdown: "# Things to Remember", structured: { variant: "medical", highlighted: false, fromConversation: [], medicines: [], notResearched: [], generalNotes: [], disclaimer: "Confirm with your doctor or pharmacist.", flags: [] }, language: "English", flags: [], sources: [] },
      { nodeId: "medicineResearchAgent", title: "Medicine info", category: "dayToDay", markdown: "# Medicine information", structured: { medicines: [], flags: [] }, language: "English", flags: [], sources: [] },
    ];
    render(<ConversationWorkspace id="c1"/>);
    expect(screen.getByRole("button", { name: "Summary" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Medicine info" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Things to remember" })).toBeTruthy();
  });
});
