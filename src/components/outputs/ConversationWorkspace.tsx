"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { ArrowLeft, Copy, Download, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@src/lib/apiClient";
import { useConversation, useOutputs, queryKeys } from "@src/hooks/useConversations";
import { useRunStream } from "@src/hooks/useRunStream";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@src/components/layout/PageHeader";
import { Button } from "@src/components/ui/button";
import { Card, CardContent } from "@src/components/ui/card";
import { MarkdownView } from "./MarkdownView";

const RunResponseSchema = z.object({ runId: z.string(), status: z.string() }).passthrough();
const categories = [
  { id: "classroom", label: "Classroom" },
  { id: "workMeeting", label: "Work meeting" },
  { id: "brainstorming", label: "Brainstorming" },
  { id: "dayToDay", label: "Day to day" },
] as const;

export function ConversationWorkspace({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const conversation = useConversation(id);
  const outputs = useOutputs(id);
  const [active, setActive] = useState<string>();
  const [resuming, setResuming] = useState(false);
  const [categoryChosen, setCategoryChosen] = useState(false);
  const data = conversation.data;
  const runId = data?.activeRunId ?? data?.latestRunId;
  const run = useRunStream(id, runId, Boolean(runId));
  const selected = outputs.data?.find((item) => item.nodeId === active) ?? outputs.data?.[0];
  const nodeStatuses = useMemo(() => {
    const latest = new Map<string, { status: string; attempt: number }>();
    for (const event of run.events) {
      if (event.type === "graph:node-status") latest.set(event.payload.node, event.payload);
    }
    return [...latest.entries()];
  }, [run.events]);
  useEffect(() => setCategoryChosen(false), [runId]);
  const awaitingCategory = data?.status === "awaiting_category" && !categoryChosen;
  const isRunning = data?.status === "running" || run.state === "connected" || run.state === "connecting";

  if (conversation.isPending || outputs.isPending) return <div className="mx-auto max-w-5xl p-6"><div className="h-7 w-64 animate-pulse rounded bg-muted" /><div className="mt-6 h-60 animate-pulse rounded-xl bg-muted" /></div>;
  if (conversation.isError || outputs.isError || !data) return <div className="mx-auto max-w-3xl p-6"><Card><CardContent className="p-6">Not found or you don’t have access.</CardContent></Card></div>;

  const download = () => {
    if (!selected) return;
    const url = URL.createObjectURL(new Blob([selected.markdown], { type: "text/markdown" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${selected.title || "manan-notes"}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  async function chooseCategory(category: (typeof categories)[number]["id"]) {
    if (!runId) return;
    setResuming(true);
    try {
      await apiRequest(`/api/conversations/${encodeURIComponent(id)}/run`, RunResponseSchema, {
        method: "POST",
        body: JSON.stringify({ runId, category }),
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.conversation(id) });
      setCategoryChosen(true);
      run.reattach();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not resume this run.");
      if (run.state !== "connected") run.reattach();
    } finally {
      setResuming(false);
    }
  }

  return <div className="mx-auto max-w-6xl p-5 py-8 sm:p-8">
    <Link href="/dashboard" className="mb-5 inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="size-4" /> All conversations</Link>
    <PageHeader
      title={data.title ?? data.transcript?.text?.split(/\s+/u).slice(0, 8).join(" ") ?? "Conversation"}
      description={`${data.category ?? "Unclassified"} · ${data.status ?? "created"}`}
      action={<div className="flex gap-2"><Button variant="outline" size="icon" aria-label="Copy Markdown" disabled={!selected} onClick={async () => { await navigator.clipboard.writeText(selected?.markdown ?? ""); toast.success("Copied"); }}><Copy className="size-4" /></Button><Button variant="outline" size="icon" aria-label="Download Markdown" disabled={!selected} onClick={download}><Download className="size-4" /></Button></div>}
    />

    {runId && <Card className="mb-5"><CardContent className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-medium">Processing status</h2><p className="mt-1 text-sm text-muted-foreground">{awaitingCategory ? "Choose a category to continue." : isRunning ? "The run continues in the background. This stream reconnects and replays missed events." : `Run ${data.status ?? "status unavailable"}`}</p></div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">{isRunning && <LoaderCircle className="size-4 animate-spin" />}{run.state === "error" ? "Reconnecting…" : run.state === "connected" ? "Live updates" : run.state === "closed" ? "Run stream closed" : "Connecting…"}</div>
      </div>
      {awaitingCategory && <div className="mt-4 flex flex-wrap gap-2">{categories.map((category) => <Button key={category.id} variant="outline" disabled={resuming} onClick={() => void chooseCategory(category.id)}>{resuming && <LoaderCircle className="size-4 animate-spin" />}{category.label}</Button>)}</div>}
      {nodeStatuses.length > 0 && <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{nodeStatuses.map(([node, status]) => <li key={node} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"><span className="truncate">{node}</span><span className="ml-3 shrink-0 text-muted-foreground">{status.status}{status.attempt > 1 ? ` · attempt ${status.attempt}` : ""}</span></li>)}</ul>}
    </CardContent></Card>}

    <div className="grid gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
      <Card><CardContent className="p-2">{outputs.data?.map((item) => <button key={item.nodeId} onClick={() => setActive(item.nodeId)} className={`mb-1 min-h-11 w-full rounded-md px-3 text-left text-sm ${selected?.nodeId === item.nodeId ? "bg-accent font-medium" : "text-muted-foreground hover:bg-accent/60"}`}>{item.title}</button>)}</CardContent></Card>
      <Card><CardContent className="min-h-[60vh] p-5 sm:p-8">
        {isRunning && <div className="mb-5 rounded-lg bg-muted p-3 text-sm">Processing continues while you navigate away. New outputs appear here as the run progresses.</div>}
        {selected ? <><h2 className="mb-6 text-xl font-semibold">{selected.title}</h2><MarkdownView markdown={selected.markdown} />{selected.flags.length > 0 && <div className="mt-8 border-t pt-4"><h3 className="mb-2 text-sm font-medium">Please review</h3><div className="flex flex-wrap gap-2">{selected.flags.map((flag, index) => <span key={index} title={flag.reason} className="rounded-full bg-amber-100 px-3 py-1 text-xs text-amber-900 dark:bg-amber-900 dark:text-amber-50">{flag.type}: {flag.text}</span>)}</div></div>}</> : <p className="text-sm text-muted-foreground">{isRunning ? "No outputs are available yet. They will appear here as agents finish." : "No outputs are available."}</p>}
      </CardContent></Card>
    </div>
  </div>;
}
