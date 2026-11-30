"use client";

import { useCallback, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ChatSourcesSchema, ChatTokenSchema } from "@/app/types/events";
import { apiRequest } from "@src/lib/apiClient";
import { readSseStream } from "@src/lib/sse";

const ChatSessionsSchema = z.object({ sessions: z.array(z.object({ sessionId: z.string(), latestAt: z.union([z.string(), z.date()]), lastMessage: z.string().optional(), conversationId: z.string().nullish(), messageCount: z.number().int() }).passthrough()) });
const ChatMessagesSchema = z.object({ messages: z.array(z.object({ _id: z.unknown().optional(), sessionId: z.string(), role: z.enum(["user", "assistant"]), content: z.string(), sources: ChatSourcesSchema.shape.sources.optional(), createdAt: z.union([z.string(), z.date()]) }).passthrough()) });
export const chatSessionsKey = ["chat-sessions"] as const;
export const chatMessagesKey = (sessionId: string) => ["chat-messages", sessionId] as const;

export function useChatSessions(enabled = true) {
  return useQuery({ queryKey: chatSessionsKey, enabled, queryFn: () => apiRequest("/api/chat/sessions", ChatSessionsSchema) });
}

export function useChatMessages(sessionId: string, authenticated = true) {
  return useQuery({ queryKey: chatMessagesKey(sessionId), enabled: Boolean(sessionId) && authenticated, queryFn: async () => (await apiRequest(`/api/chat/sessions/${encodeURIComponent(sessionId)}/messages`, ChatMessagesSchema)).messages });
}

export function useChatStream() {
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [sources, setSources] = useState<z.infer<typeof ChatSourcesSchema>["sources"]>([]);
  const [error, setError] = useState<string>();
  const controllerRef = useRef<AbortController | undefined>(undefined);
  const cancel = useCallback(() => controllerRef.current?.abort(), []);

  const send = useCallback(async (input: { message: string; sessionId: string; conversationId?: string }) => {
    cancel();
    const controller = new AbortController();
    controllerRef.current = controller;
    setStreaming(true);
    setStreamText("");
    setSources([]);
    setError(undefined);
    let answer = "";
    let finalSources: z.infer<typeof ChatSourcesSchema>["sources"] = [];
    try {
      await readSseStream({
        url: "/api/chatAgent",
        method: "POST",
        signal: controller.signal,
        body: JSON.stringify(input),
        onMessage(message) {
          const value: unknown = JSON.parse(message.data);
          if (message.event === "chat:token") {
            const parsed = ChatTokenSchema.safeParse(value);
            if (!parsed.success) return;
            answer += parsed.data.token;
            setStreamText(answer);
          } else if (message.event === "chat:sources") {
            const parsed = ChatSourcesSchema.safeParse(value);
            if (parsed.success) {
              finalSources = parsed.data.sources;
              setSources(finalSources);
            }
          } else if (message.event === "error") {
            const parsed = z.object({ error: z.object({ message: z.string() }) }).safeParse(value);
            throw new Error(parsed.success ? parsed.data.error.message : "Chat request failed.");
          }
        },
      });
      return { answer, sources: finalSources };
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Chat request failed.";
      setError(message);
      throw cause;
    } finally {
      setStreaming(false);
    }
  }, [cancel]);

  return { send, cancel, streaming, streamText, sources, error };
}
