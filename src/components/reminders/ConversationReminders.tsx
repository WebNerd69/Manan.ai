"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { apiRequest } from "@src/lib/apiClient";
import { Button } from "@src/components/ui/button";
import { Card, CardContent } from "@src/components/ui/card";

const ReminderSchema = z.object({
  _id: z.unknown().optional(), id: z.string().optional(), title: z.string(), dateISO: z.string().optional(),
  status: z.string(), ambiguous: z.boolean().optional(), sourceQuote: z.string().optional(),
}).passthrough();
const RemindersSchema = z.object({ reminders: z.array(ReminderSchema) });
const UndoSchema = z.object({ status: z.string() }).passthrough();
type Reminder = z.infer<typeof ReminderSchema>;
const queryKey = (conversationId: string) => ["reminders", "conversation", conversationId] as const;
const idOf = (item: Reminder) => typeof item._id === "string" ? item._id : item.id ?? "";

function groupOf(item: Reminder): "created" | "pending" | "review" {
  if (item.ambiguous || ["pending", "ambiguous", "needs_date_check"].includes(item.status)) return "review";
  if (item.status === "created") return "created";
  if (item.status === "pending_auth") return "pending";
  return "review";
}

function formatDate(value?: string) {
  if (!value || Number.isNaN(Date.parse(value))) return "Date to confirm";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function ConversationReminders({ conversationId }: { conversationId: string }) {
  const queryClient = useQueryClient();
  const key = queryKey(conversationId);
  const reminders = useQuery({
    queryKey: key,
    queryFn: () => apiRequest(`/api/reminders?conversationId=${encodeURIComponent(conversationId)}`, RemindersSchema),
  });
  const undo = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/reminders/${encodeURIComponent(id)}/undo`, UndoSchema, { method: "POST" }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<z.infer<typeof RemindersSchema>>(key);
      queryClient.setQueryData<z.infer<typeof RemindersSchema>>(key, (current) => current ? {
        reminders: current.reminders.map((item) => idOf(item) === id ? { ...item, status: "undone" } : item),
      } : current);
      return { previous };
    },
    onError: (error, _id, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      toast.error(error instanceof Error ? error.message : "Could not undo this reminder.");
    },
    onSuccess: () => toast.success("Reminder undone"),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["reminders"] }),
  });

  const visible = reminders.data?.reminders.filter((item) => item.status !== "undone") ?? [];
  const groups = [
    { id: "created", label: "Created" },
    { id: "pending", label: "Pending sign-in" },
    { id: "review", label: "Needs date check" },
  ] as const;

  return <section className="mt-6" aria-labelledby="conversation-reminders-title">
    <h2 id="conversation-reminders-title" className="mb-3 flex items-center gap-2 text-lg font-semibold"><CalendarDays className="size-4"/>Reminders</h2>
    {reminders.isPending ? <div className="h-24 animate-pulse rounded-xl bg-muted" aria-label="Loading conversation reminders"/> : reminders.isError ? <Card><CardContent className="p-5"><p role="alert" className="text-sm text-destructive">Couldn’t load reminders for this conversation.</p><Button variant="outline" className="mt-3" onClick={() => void reminders.refetch()}>Try again</Button></CardContent></Card> : visible.length === 0 ? <Card><CardContent className="p-5 text-sm text-muted-foreground">No reminders were created from this conversation.</CardContent></Card> : <div className="space-y-4">
      {groups.map((group) => {
        const items = visible.filter((item) => groupOf(item) === group.id);
        if (!items.length) return null;
        return <section key={group.id} aria-label={group.label}>
          <h3 className="mb-2 text-sm font-medium">{group.label} <span className="font-normal text-muted-foreground">({items.length})</span></h3>
          <ul className="grid gap-2">{items.map((item, index) => {
            const id = idOf(item);
            return <li key={id || `${item.title}-${index}`}><Card><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0"><p className="font-medium">{item.title}</p><p className="mt-1 text-sm text-muted-foreground">{formatDate(item.dateISO)}</p>{item.sourceQuote && <p className="mt-2 text-xs text-muted-foreground">“{item.sourceQuote}”</p>}</div>
              <Button variant="outline" size="sm" onClick={() => undo.mutate(id)} disabled={!id || undo.isPending}><RotateCcw className="size-4"/>Undo</Button>
            </CardContent></Card></li>;
          })}</ul>
        </section>;
      })}
    </div>}
  </section>;
}
