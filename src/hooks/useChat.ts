"use client";

import { useCallback, useRef, useState } from "react";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { ChatAmendmentSchema, ChatSourcesSchema, ChatTitleSchema, ChatTokenSchema } from "@/app/types/events";
import { apiRequest } from "@src/lib/apiClient";
import { readSseStream } from "@src/lib/sse";

const ChatSessionsSchema = z.object({ sessions: z.array(z.object({ sessionId: z.string(), title: z.string(), updatedAt: z.union([z.string(), z.date()]), lastMessagePreview: z.string().optional(), isNew: z.boolean().optional() }).passthrough()), nextCursor: z.string().optional() });
const ChatMessagesSchema = z.object({ messages: z.array(z.object({ _id: z.unknown().optional(), sessionId: z.string(), role: z.enum(["user", "assistant"]), content: z.string(), sources: ChatSourcesSchema.shape.sources.optional(), createdAt: z.union([z.string(), z.date()]) }).passthrough()) });
const ChatAmendmentsSchema = z.object({ amendments: z.array(z.object({ id: z.string().uuid(), instruction: z.string().max(500), type: z.enum(["correction", "preference", "note"]), status: z.enum(["active", "revoked"]), createdAt: z.union([z.string(), z.date()]) }).passthrough()) });
export const chatSessionsKey = ["chat-sessions"] as const;
export const chatMessagesKey = (sessionId: string) => ["chat-messages", sessionId] as const;
export const chatAmendmentsKey = (sessionId: string) => ["chat-amendments", sessionId] as const;
export function prefetchChatMessages(queryClient: QueryClient, sessionId: string) {
  return queryClient.prefetchQuery({ queryKey: chatMessagesKey(sessionId), staleTime: 60_000, queryFn: async () => (await apiRequest(`/api/chat/sessions/${encodeURIComponent(sessionId)}/messages`, ChatMessagesSchema)).messages });
}

export function useChatSessions(enabled = true) {
  return useQuery({ queryKey: chatSessionsKey, enabled, staleTime: 60_000, queryFn: () => apiRequest("/api/chat/sessions", ChatSessionsSchema) });
}

export function useChatMessages(sessionId: string, authenticated = true, isNew = false) {
  return useQuery({ queryKey: chatMessagesKey(sessionId), enabled: Boolean(sessionId) && authenticated && !isNew, staleTime: 60_000, queryFn: async () => (await apiRequest(`/api/chat/sessions/${encodeURIComponent(sessionId)}/messages`, ChatMessagesSchema)).messages });
}

export function useChatAmendments(sessionId: string, authenticated = true) {
  return useQuery({ queryKey: chatAmendmentsKey(sessionId), enabled: Boolean(sessionId) && authenticated, staleTime: 30_000, queryFn: () => apiRequest(`/api/chat/sessions/${encodeURIComponent(sessionId)}/amendments`, ChatAmendmentsSchema) });
}

export function revokeChatAmendment(sessionId: string, id: string) {
  return apiRequest(`/api/chat/sessions/${encodeURIComponent(sessionId)}/amendments/${encodeURIComponent(id)}`, z.object({ id: z.string(), status: z.literal("revoked") }), { method: "DELETE" });
}

export function useChatStream() {
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [sources, setSources] = useState<z.infer<typeof ChatSourcesSchema>["sources"]>([]);
  const [error, setError] = useState<string>();
  const [title, setTitle] = useState<string>();
  const [amendment, setAmendment] = useState<z.infer<typeof ChatAmendmentSchema>>();
  const controllerRef = useRef<AbortController | undefined>(undefined);
  const cancel = useCallback(() => {
    controllerRef.current?.abort();
    setStreaming(false);
  }, []);
  const reset = useCallback(() => {
    cancel();
    setStreamText("");
    setSources([]);
    setError(undefined);
    setTitle(undefined);
    setAmendment(undefined);
  }, [cancel]);

  const send = useCallback(async (input: { message: string; sessionId: string; conversationId?: string }) => {
    cancel();
    const controller = new AbortController();
    controllerRef.current = controller;
    setStreaming(true);
    setStreamText("");
    setSources([]);
    setError(undefined);
    setTitle(undefined);
    setAmendment(undefined);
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
          } else if (message.event === "chat:title") {
            const parsed = ChatTitleSchema.safeParse(value);
            if (parsed.success) setTitle(parsed.data.title);
          } else if (message.event === "chat:amendment") {
            const parsed = ChatAmendmentSchema.safeParse(value);
            if (parsed.success) setAmendment(parsed.data);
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

  return { send, cancel, reset, streaming, streamText, sources, error, title, amendment };
}
