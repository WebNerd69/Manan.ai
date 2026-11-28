// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConversationReminders } from "./ConversationReminders";

const mocks = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock("@src/lib/apiClient", () => ({ apiRequest: mocks.apiRequest }));

describe("ConversationReminders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    let undone = false;
    mocks.apiRequest.mockImplementation((path: string) => {
      if (path.includes("/api/reminders?conversationId=")) {
        return Promise.resolve({ reminders: undone ? [] : [
          { _id: "r1", title: "Review prescription", status: "pending_auth", dateISO: "2026-12-01T10:00:00.000Z", sourceQuote: "Take after meals", ambiguous: false },
          { _id: "r2", title: "Confirm appointment date", status: "pending_auth", dateISO: "", ambiguous: true },
        ] });
      }
      if (path.endsWith("/undo")) { undone = true; return Promise.resolve({ status: "undone" }); }
      return Promise.reject(new Error("Unexpected request"));
    });
  });

  it("shows conversation reminders by status and supports undo", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><ConversationReminders conversationId="0123456789abcdef01234567" /></QueryClientProvider>);

    expect(await screen.findByText("Review prescription")).toBeTruthy();
    expect(screen.getByRole("heading", { name: /pending sign-in/i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /needs date check/i })).toBeTruthy();
    expect(screen.getByText(/Take after meals/u)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: /undo/i })[0]);
    await waitFor(() => expect(mocks.apiRequest).toHaveBeenCalledWith("/api/reminders/r1/undo", expect.anything(), expect.objectContaining({ method: "POST" })));
    await waitFor(() => expect(screen.queryByText("Review prescription")).toBeNull());
    queryClient.clear();
  });
});
