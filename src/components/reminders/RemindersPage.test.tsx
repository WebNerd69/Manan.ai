// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RemindersPage } from "./RemindersPage";

const mocks = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock("@src/lib/apiClient", () => ({ apiRequest: mocks.apiRequest }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

describe("RemindersPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    let undone = false;
    mocks.apiRequest.mockImplementation((path: string) => {
      if (path === "/api/reminders") return Promise.resolve({ reminders: undone ? [] : [{ _id: "r1", title: "Send project deck", status: "pending_auth", dateISO: "2026-12-01T10:00:00.000Z", conversationId: "0123456789abcdef01234567", ambiguous: false }] });
      if (path.endsWith("/undo")) { undone = true; return Promise.resolve({ status: "undone" }); }
      return Promise.resolve({ url: "https://calendar.example.test/connect" });
    });
  });

  it("groups reminders, links the source, and undoes optimistically", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><RemindersPage /></QueryClientProvider>);

    expect(await screen.findByRole("heading", { name: /pending sign-in/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /open conversation/i }).getAttribute("href")).toBe("/conversations/0123456789abcdef01234567");
    fireEvent.click(screen.getByRole("button", { name: /undo/i }));

    await waitFor(() => expect(mocks.apiRequest).toHaveBeenCalledWith("/api/reminders/r1/undo", expect.anything(), expect.objectContaining({ method: "POST" })));
    await waitFor(() => expect(screen.queryByText("Send project deck")).toBeNull());
    queryClient.clear();
  });
});
