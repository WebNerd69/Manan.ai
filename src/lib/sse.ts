export type SseMessage = { event: string; data: string; id?: string };

export async function readSseStream(input: {
  url: string;
  signal: AbortSignal;
  method?: "GET" | "POST";
  body?: string;
  lastEventId?: string;
  onMessage(message: SseMessage): void;
}): Promise<string | undefined> {
  const response = await fetch(input.url, {
    method: input.method ?? "GET",
    credentials: "same-origin",
    cache: "no-store",
    signal: input.signal,
    headers: {
      accept: "text/event-stream",
      ...(input.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(input.lastEventId ? { "Last-Event-ID": input.lastEventId } : {}),
    },
    ...(input.body !== undefined ? { body: input.body } : {}),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: { message?: unknown } } | null;
    const message = typeof payload?.error?.message === "string" ? payload.error.message : undefined;
    throw new Error(response.status === 401 ? "Sign in required." : message ?? "Could not attach to the stream.");
  }
  if (!response.body) throw new Error("The run stream has no response body.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let event = "message";
  let data: string[] = [];
  let id: string | undefined;
  let cursor = input.lastEventId;

  const dispatch = () => {
    if (data.length > 0) {
      if (id !== undefined) cursor = id;
      input.onMessage({ event, data: data.join("\n"), ...(id !== undefined ? { id } : {}) });
    }
    event = "message";
    data = [];
    id = undefined;
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      let newline = buffer.indexOf("\n");
      while (newline >= 0) {
        let line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        if (line.endsWith("\r")) line = line.slice(0, -1);
        if (line === "") dispatch();
        else if (!line.startsWith(":")) {
          const separator = line.indexOf(":");
          const field = separator < 0 ? line : line.slice(0, separator);
          const content = separator < 0 ? "" : line.slice(separator + 1).replace(/^ /u, "");
          if (field === "event") event = content;
          else if (field === "data") data.push(content);
          else if (field === "id" && !content.includes("\0")) id = content;
        }
        newline = buffer.indexOf("\n");
      }
      if (done) break;
    }
  } finally {
    reader.releaseLock();
  }
  return cursor;
}
