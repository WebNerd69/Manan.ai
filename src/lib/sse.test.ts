import { afterEach, describe, expect, it, vi } from "vitest";
import { readSseStream } from "./sse";

afterEach(() => vi.unstubAllGlobals());

describe("readSseStream", () => {
  it("parses events split across chunks and joins multiline data", async () => {
    const encoder = new TextEncoder();
    const response = new Response(new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode("id: 8\nevent: graph:node-status\ndata: {\"node\":\n"));
        controller.enqueue(encoder.encode("data: \"classifierNode\"}\n\n: heartbeat\n\n"));
        controller.close();
      },
    }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
    const messages: Array<{ event: string; data: string; id?: string }> = [];

    const cursor = await readSseStream({ url: "/stream", signal: new AbortController().signal, onMessage: (message) => messages.push(message) });

    expect(messages).toEqual([{ event: "graph:node-status", data: "{\"node\":\n\"classifierNode\"}", id: "8" }]);
    expect(cursor).toBe("8");
  });

  it("sends the last event ID when reconnecting", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(": keep-alive\n\n"));
    vi.stubGlobal("fetch", fetchMock);

    await readSseStream({ url: "/stream", signal: new AbortController().signal, lastEventId: "21", onMessage: () => undefined });

    expect(fetchMock).toHaveBeenCalledWith("/stream", expect.objectContaining({
      headers: expect.objectContaining({ "Last-Event-ID": "21" }),
    }));
  });
});
