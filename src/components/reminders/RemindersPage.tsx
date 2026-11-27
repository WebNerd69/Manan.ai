"use client";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { CalendarDays } from "lucide-react";
import { PageHeader } from "@src/components/layout/PageHeader";
import { Card, CardContent } from "@src/components/ui/card";
import { apiRequest } from "@src/lib/apiClient";
const schema = z.object({ reminders: z.array(z.object({ _id: z.unknown().optional(), id: z.string().optional(), title: z.string(), dateISO: z.string().optional(), status: z.string() }).passthrough()) });
export function RemindersPage() {
  const reminders = useQuery({ queryKey: ["reminders"], queryFn: () => apiRequest("/api/reminders", schema) });
  return <div className="mx-auto max-w-4xl p-5 py-8 sm:p-8"><PageHeader title="Reminders" description="Dates and follow-ups from your conversations."/>
    {reminders.isPending ? <div className="h-32 animate-pulse rounded-xl bg-muted"/> : reminders.isError ? <p className="text-sm text-destructive">Couldn’t load reminders.</p> : reminders.data.reminders.length === 0 ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground"><CalendarDays className="mx-auto mb-3 size-5"/>No reminders yet.</CardContent></Card> : <div className="grid gap-3">{reminders.data.reminders.map((reminder, index) => <Card key={String(reminder._id ?? reminder.id ?? index)}><CardContent className="flex justify-between p-4"><div><p className="font-medium">{reminder.title}</p><p className="mt-1 text-sm text-muted-foreground">{reminder.dateISO ?? "Date to confirm"}</p></div><span className="text-xs text-muted-foreground">{reminder.status}</span></CardContent></Card>)}</div>}
  </div>;
}
