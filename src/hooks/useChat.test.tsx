// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useChatStream } from "@src/hooks/useChat";

const mocks = vi.hoisted(() => ({ readSseStream: vi.fn() }));
vi.mock("@src/lib/sse", () => ({ readSseStream: mocks.readSseStream }));

describe("useChatStream", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.readSseStream.mockImplementation(async (options: { onMessage: (event: { event: string; data: string }) => void }) => {
      options.onMessage({ event: "chat:token", data: JSON.stringify({ token: "A useful answer" }) });
      options.onMessage({ event: "chat:sources", data: JSON.stringify({ sources: [{ conversationId: "conversation-1", outputId: "output-1", sourceNode: "summarySynthesizerAgent", title: "Lecture notes" }] }) });
    });
  });

  it("streams validated tokens and source citations to the chat state", async () => {
    const queryClient = new QueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useChatStream(), { wrapper });

    await act(async () => { await result.current.send({ message: "What did we cover?", sessionId: "session-1", conversationId: "conversation-1" }); });

    expect(result.current.streamText).toBe("A useful answer");
    expect(result.current.sources).toEqual([{ conversationId: "conversation-1", outputId: "output-1", sourceNode: "summarySynthesizerAgent", title: "Lecture notes", externalUrls: [] }]);
    expect(result.current.streaming).toBe(false);
    queryClient.clear();
  });
});
