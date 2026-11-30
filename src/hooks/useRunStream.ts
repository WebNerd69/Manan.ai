"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  ClassificationNeedsCategorySchema,
  ClassificationResultSchema,
  GraphNodeStatusSchema,
  ResearchProgressSchema,
  RunCompletedSchema,
} from "@/app/types/events";
import { queryKeys } from "@src/hooks/useConversations";
import { readSseStream } from "@src/lib/sse";

const RunErrorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const RunEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("graph:node-status"), payload: GraphNodeStatusSchema }),
  z.object({ type: z.literal("research:progress"), payload: ResearchProgressSchema }),
  z.object({ type: z.literal("classification:result"), payload: ClassificationResultSchema }),
  z.object({ type: z.literal("classification:needs_category"), payload: ClassificationNeedsCategorySchema }),
  z.object({ type: z.literal("run:completed"), payload: RunCompletedSchema }),
  z.object({ type: z.literal("error"), payload: RunErrorSchema }),
]);

export type RunClientEvent = z.infer<typeof RunEventSchema>;

export function useRunStream(conversationId: string, runId: string | undefined, enabled: boolean) {
  const queryClient = useQueryClient();
  const [events, setEvents] = useState<RunClientEvent[]>([]);
  const [state, setState] = useState<"idle" | "connecting" | "connected" | "closed" | "error">("idle");
  const [attachVersion, setAttachVersion] = useState(0);
  const cursorRef = useRef<string | undefined>(undefined);
  const attachedRunIdRef = useRef<string | undefined>(undefined);
  const reattach = useCallback(() => setAttachVersion((version) => version + 1), []);

  useEffect(() => {
    if (attachedRunIdRef.current !== runId) {
      attachedRunIdRef.current = runId;
      cursorRef.current = undefined;
      setEvents([]);
    }
    if (!enabled || !runId) {
      setState("idle");
      return;
    }
    const controller = new AbortController();
    let cursor = cursorRef.current;
    let retryDelay = 500;
    setState("connecting");

    const attach = async () => {
      while (!controller.signal.aborted) {
        try {
          setState("connecting");
          cursor = await readSseStream({
            url: `/api/conversations/${encodeURIComponent(conversationId)}/run/stream?runId=${encodeURIComponent(runId)}`,
            signal: controller.signal,
            ...(cursor ? { lastEventId: cursor } : {}),
            onMessage(message) {
              setState("connected");
              if (message.id) {
                cursor = message.id;
                cursorRef.current = message.id;
              }
              if (message.event === "error") {
                const parsed = RunErrorSchema.safeParse(JSON.parse(message.data) as unknown);
                if (parsed.success) setEvents((prior) => [...prior.slice(-99), { type: "error", payload: parsed.data }]);
                return;
              }
              const parsed = RunEventSchema.safeParse({ type: message.event, payload: JSON.parse(message.data) as unknown });
              if (!parsed.success) return;
              setEvents((prior) => [...prior.slice(-99), parsed.data]);
              if (parsed.data.type === "run:completed") {
                void queryClient.invalidateQueries({ queryKey: queryKeys.conversation(conversationId) });
                void queryClient.invalidateQueries({ queryKey: queryKeys.outputs(conversationId) });
                void queryClient.invalidateQueries({ queryKey: queryKeys.conversations });
              }
            },
          });
          setState("closed");
          void queryClient.invalidateQueries({ queryKey: queryKeys.conversation(conversationId) });
          void queryClient.invalidateQueries({ queryKey: queryKeys.outputs(conversationId) });
          void queryClient.invalidateQueries({ queryKey: queryKeys.conversations });
          return;
        } catch {
          if (controller.signal.aborted) return;
          setState("error");
          await new Promise<void>((resolve) => setTimeout(resolve, retryDelay));
          retryDelay = Math.min(retryDelay * 2, 5_000);
        }
      }
    };
    void attach();
    return () => controller.abort();
  }, [attachVersion, conversationId, enabled, queryClient, runId]);

  return { events, state, reattach };
}
