// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatPage } from "./ChatPage";

const mocks = vi.hoisted(() => ({ send: vi.fn(), cancel: vi.fn(), reset: vi.fn(), useChatMessages: vi.fn(), router: { replace: vi.fn() }, searchParams: new URLSearchParams(), conversations: [] as unknown[] }));
vi.mock("next/navigation", () => ({ useRouter: () => mocks.router, useSearchParams: () => mocks.searchParams }));
vi.mock("@src/hooks/useConversations", () => ({ useConversations: () => ({ data: mocks.conversations }) }));
vi.mock("@src/providers/clerk-safe", () => ({ useClerkConfigured: () => true, useFeatureConfigured: () => true }));
vi.mock("@src/hooks/useChat", async () => {
    const actual = await vi.importActual<typeof import("@src/hooks/useChat")>("@src/hooks/useChat");
    return { ...actual, useChatMessages: mocks.useChatMessages, useChatAmendments: () => ({ data: { amendments: [] } }), useChatStream: () => ({ send: mocks.send, cancel: mocks.cancel, reset: mocks.reset, streaming: false, streamText: "", sources: [], error: undefined }) };
});

describe("ChatPage new session behavior", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        sessionStorage.clear();
        mocks.useChatMessages.mockImplementation((_sessionId: string, _authenticated: boolean, isNew: boolean) => ({ data: [], isPending: false, isError: false, refetch: vi.fn(), isNew }));
        mocks.send.mockResolvedValue({ answer: "Hello", sources: [] });
    });

    function renderPage() {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        return render(<QueryClientProvider client={queryClient}><ChatPage /></QueryClientProvider>);
    }

    it("opens New chat synchronously without a network request and persists only on first send", async () => {
        const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"));
        renderPage();
        await waitFor(() => expect(screen.getByRole("button", { name: /New chat/i })).toBeTruthy());
        fireEvent.click(screen.getByRole("button", { name: /New chat/i }));
        expect(screen.getByText("Where should we begin?")).toBeTruthy();
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(mocks.useChatMessages).toHaveBeenLastCalledWith(expect.stringMatching(/^[0-9a-f-]{36}$/iu), true, true);

        fireEvent.change(screen.getByRole("textbox"), { target: { value: "Hi" } });
        expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("Hi");
        fireEvent.submit(screen.getByRole("textbox").closest("form")!);
        await waitFor(() => expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({ message: "Hi", sessionId: expect.stringMatching(/^[0-9a-f-]{36}$/iu) })));
        expect(mocks.useChatMessages).toHaveBeenLastCalledWith(expect.stringMatching(/^[0-9a-f-]{36}$/iu), true, true);
        fetchSpy.mockRestore();
    });

    it("renders assistant Markdown in a borderless bubble without a Manan label", () => {
        const sessionId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
        sessionStorage.setItem("manan-chat-session", sessionId);
        mocks.useChatMessages.mockReturnValue({ data: [{ _id: "message-1", sessionId, role: "assistant", content: "**Bold answer**\n\n- item", sources: [], createdAt: new Date() }], isPending: false, isError: false, refetch: vi.fn() });
        renderPage();
        expect(screen.getByText("Bold answer").tagName).toBe("STRONG");
        expect(screen.getByText("item")).toBeTruthy();
        expect(screen.queryByText("Manan")).toBeNull();
        const bubble = screen.getByText("Bold answer").closest("article")?.parentElement;
        expect(bubble?.className).not.toContain("border");
    });
});
