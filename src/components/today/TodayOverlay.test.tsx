// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TodayOverlay } from "./TodayOverlay";

const useDigestMock = vi.hoisted(() => vi.fn());
vi.mock("@src/hooks/useTodayDigest", () => ({ useTodayDigest: useDigestMock }));
vi.mock("@src/components/ui/dialog", () => ({
  Dialog: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  DialogContent: ({ children }: { children: React.ReactNode }) => <section role="dialog">{children}</section>,
  DialogDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
  DialogHeader: ({ children }: { children: React.ReactNode }) => <header>{children}</header>,
  DialogTitle: ({ children }: { children: React.ReactNode }) => <h1>{children}</h1>,
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("TodayOverlay states", () => {
  it("shows a retry action for a digest error", () => {
    const refetch = vi.fn(); useDigestMock.mockReturnValue({ isPending: false, isError: true, refetch });
    render(<TodayOverlay open onOpenChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledOnce();
  });
  it("shows the empty state and its recording link", () => {
    useDigestMock.mockReturnValue({ isPending: false, isError: false, data: { range:"today", timezone:"UTC", generatedAt:"2026-11-29T00:00:00.000Z", decks:[], todoLists:[], lists:[], counts:{cards:0,todoLists:0,lists:0,openTasks:0,total:0} } });
    render(<TodayOverlay open onOpenChange={vi.fn()} />);
    expect(screen.getByText("Nothing for today yet.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Record" }).getAttribute("href")).toBe("/record");
  });
});
