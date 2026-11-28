"use client";

import Link from "next/link";
import { useEffect, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, ExternalLink, LoaderCircle, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { PageHeader } from "@src/components/layout/PageHeader";
import { Button } from "@src/components/ui/button";
import { Card, CardContent } from "@src/components/ui/card";
import { apiRequest } from "@src/lib/apiClient";

const ReminderSchema = z.object({
  _id: z.unknown().optional(), id: z.string().optional(), title: z.string(), dateISO: z.string().optional(),
  status: z.string(), ambiguous: z.boolean().optional(), conversationId: z.string().optional(), sourceQuote: z.string().optional(),
}).passthrough();
const RemindersSchema = z.object({ reminders: z.array(ReminderSchema) });
const CalendarUrlSchema = z.object({ url: z.string().url() });
const UndoSchema = z.object({ status: z.string() }).passthrough();
type Reminder = z.infer<typeof ReminderSchema>;
const reminderId = (item: Reminder) => typeof item._id === "string" ? item._id : item.id ?? "";
const groups = [
  { id: "created", title: "Created", test: (item: Reminder) => item.status === "created" },
  { id: "pending", title: "Pending sign-in", test: (item: Reminder) => item.status === "pending_auth" },
  { id: "ambiguous", title: "Needs date check", test: (item: Reminder) => item.ambiguous === true || ["pending", "ambiguous", "needs_date_check"].includes(item.status) },
];
function dateLabel(dateISO?: string) {
  if (!dateISO || Number.isNaN(Date.parse(dateISO))) return "Date to confirm";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(dateISO));
}

export function RemindersPage() {
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const reminders = useQuery({ queryKey: ["reminders"], queryFn: () => apiRequest("/api/reminders", RemindersSchema) });
  const undo = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/reminders/${encodeURIComponent(id)}/undo`, UndoSchema, { method: "POST" }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["reminders"] });
      const previous = queryClient.getQueryData<z.infer<typeof RemindersSchema>>(["reminders"]);
      queryClient.setQueryData<z.infer<typeof RemindersSchema>>(["reminders"], (current) => current ? { reminders: current.reminders.map((item) => reminderId(item) === id ? { ...item, status: "undone" } : item) } : current);
      return { previous };
    },
    onError: (error, _id, context) => { if (context?.previous) queryClient.setQueryData(["reminders"], context.previous); toast.error(error instanceof Error ? error.message : "Could not undo this reminder."); },
    onSuccess: () => toast.success("Reminder undone"),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["reminders"] }),
  });
  const calendar = useMutation({
    mutationFn: () => apiRequest("/api/calendar/connect", CalendarUrlSchema),
    onSuccess: ({ url }) => { window.location.assign(url); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not connect Google Calendar."),
  });

  useEffect(() => {
    const result = params.get("calendar");
    if (result === "connected") toast.success("Google Calendar connected");
    else if (result === "error") toast.error("Google Calendar could not be connected");
    if (result) window.history.replaceState({}, "", "/reminders");
  }, [params]);

  const pendingCount = useMemo(() => reminders.data?.reminders.filter((item) => item.status === "pending_auth").length ?? 0, [reminders.data]);
  return <div className="mx-auto max-w-4xl p-5 py-8 sm:p-8">
    <PageHeader title="Reminders" description="Dates and follow-ups from your conversations." action={<Button variant="outline" onClick={() => calendar.mutate()} disabled={calendar.isPending}>{calendar.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <CalendarDays className="size-4" />}Connect Google Calendar</Button>} />
    {pendingCount > 0 && <Card className="mb-5 border-primary/30"><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><p className="text-sm">{pendingCount} reminder{pendingCount === 1 ? " is" : "s are"} waiting for Calendar sign-in.</p><Button variant="outline" size="sm" onClick={() => calendar.mutate()} disabled={calendar.isPending}>Connect Calendar <ExternalLink className="size-4" /></Button></CardContent></Card>}
    {reminders.isPending ? <div className="space-y-3" aria-label="Loading reminders"><div className="h-20 animate-pulse rounded-xl bg-muted"/><div className="h-20 animate-pulse rounded-xl bg-muted"/></div> : reminders.isError ? <Card><CardContent className="p-6"><p role="alert" className="text-sm text-destructive">Couldn’t load reminders.</p><Button className="mt-3" variant="outline" onClick={() => void reminders.refetch()}>Try again</Button></CardContent></Card> : reminders.data.reminders.filter((item) => item.status !== "undone").length === 0 ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground"><CalendarDays className="mx-auto mb-3 size-5"/>No reminders yet. They’ll appear here when a conversation surfaces a date or follow-up.</CardContent></Card> : <div className="space-y-6">{groups.map((group) => {
      const items = reminders.data.reminders.filter(group.test);
      if (!items.length) return null;
      return <section key={group.id} aria-labelledby={`reminders-${group.id}`}><h2 id={`reminders-${group.id}`} className="mb-3 text-sm font-semibold">{group.title} <span className="font-normal text-muted-foreground">({items.length})</span></h2><div className="grid gap-3">{items.map((item, index) => {
        const id = reminderId(item);
        return <Card key={id || `${item.title}-${index}`}><CardContent className="flex flex-wrap items-center justify-between gap-4 p-4"><div className="min-w-0"><p className="font-medium">{item.title}</p><p className="mt-1 text-sm text-muted-foreground">{dateLabel(item.dateISO)}</p>{item.conversationId && <Link className="mt-2 inline-flex min-h-8 items-center gap-1 text-xs text-primary underline-offset-4 hover:underline" href={`/conversations/${encodeURIComponent(item.conversationId)}`}>Open conversation <ExternalLink className="size-3"/></Link>}{item.sourceQuote && <p className="mt-2 max-w-prose text-xs text-muted-foreground">“{item.sourceQuote}”</p>}</div><div className="flex items-center gap-3"><span className="rounded-full bg-muted px-2.5 py-1 text-xs">{item.status === "created" ? "In Calendar" : item.status === "pending_auth" ? "Waiting for sign-in" : "Check date"}</span>{id && <Button variant="outline" size="sm" onClick={() => undo.mutate(id)} disabled={undo.isPending}><RotateCcw className="size-4"/>Undo</Button>}</div></CardContent></Card>;
      })}</div></section>;
    })}</div>}
  </div>;
}
