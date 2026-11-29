"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { useConversations } from "@src/hooks/useConversations";
import { conversationId } from "@src/types/client";
import { useRunStream } from "@src/hooks/useRunStream";

function TrackedRun({ id, title, runId }: { id: string; title: string; runId: string }) {
  const stream = useRunStream(id, runId, true);
  const queryClient = useQueryClient();
  const notified = useRef(false);
  useEffect(() => {
    if (notified.current || !stream.events.some((event) => event.type === "run:completed")) return;
    notified.current = true;
    void queryClient.invalidateQueries({ queryKey: ["today-digest"] });
    toast.success(`${title} is ready`, { action: { label: "Open", onClick: () => { window.location.href = `/conversations/${encodeURIComponent(id)}`; } } });
  }, [id, queryClient, stream.events, title]);
  return <Link href={`/conversations/${encodeURIComponent(id)}`} className="inline-flex min-h-9 max-w-56 items-center gap-2 truncate rounded-full border bg-background px-3 text-xs text-muted-foreground" title={`Processing ${title}`}><LoaderCircle className="size-3.5 shrink-0 animate-spin"/>Processing · {title}</Link>;
}

export function RunTracker() {
  const conversations = useConversations();
  const active = conversations.data?.filter((conversation) => conversation.status === "running" && conversation.activeRunId) ?? [];
  if (!active.length) return null;
  return <div aria-label="Active processing runs" className="fixed right-3 top-3 z-30 flex max-w-[calc(100vw-1.5rem)] flex-col gap-2 sm:right-5 sm:top-5">{active.map((item) => {
    const id = conversationId(item);
    return id && item.activeRunId ? <TrackedRun key={`${id}:${item.activeRunId}`} id={id} runId={item.activeRunId} title={item.title ?? "Conversation"}/> : null;
  })}</div>;
}
