"use client";

import { useEffect, useMemo, useState } from "react";
import { UserProfile } from "@clerk/nextjs";
import { useTheme } from "next-themes";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { PageHeader } from "@src/components/layout/PageHeader";
import { Card, CardContent } from "@src/components/ui/card";
import { Button } from "@src/components/ui/button";
import { Input } from "@src/components/ui/input";
import { Textarea } from "@src/components/ui/textarea";
import { useCapabilities } from "@src/hooks/useCapabilities";
import { useSaveSettings, useSettings } from "@src/hooks/useSettings";
import { languageName } from "@src/lib/languages";
import { apiRequest } from "@src/lib/apiClient";

export function SettingsPage() {
  const { setTheme, theme } = useTheme();
  const settings = useSettings();
  const capabilities = useCapabilities();
  const save = useSaveSettings();
  const calendarStatus = useQuery({
    queryKey: ["calendar-status"],
    queryFn: () => apiRequest("/api/calendar/status", z.object({ connected: z.boolean() })),
  });
  const calendarConnect = useMutation({
    mutationFn: () => apiRequest("/api/calendar/connect", z.object({ url: z.string().url() })),
    onSuccess: ({ url }) => window.location.assign(url),
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not connect Google Calendar."),
  });
  const [outputLanguage, setOutputLanguage] = useState<string>();
  const [timezone, setTimezone] = useState<string>();
  const [spokenLanguages, setSpokenLanguages] = useState<string[]>();
  const [keytermsText, setKeytermsText] = useState<string>();
  const stored = settings.data;
  const selectedLanguages = spokenLanguages ?? stored?.spokenLanguages ?? [];
  const keyterms = (keytermsText ?? stored?.keyterms.join(", ") ?? "").split(/[,;\n]/u).map((term) => term.trim()).filter(Boolean);
  const languages = useMemo(() => [...new Set([...(capabilities.data?.streamingLanguages ?? []), ...(capabilities.data?.batchLanguages ?? [])])].sort(), [capabilities.data]);

  useEffect(() => {
    if (stored && timezone === undefined) setTimezone(stored.timezoneConfigured === false ? Intl.DateTimeFormat().resolvedOptions().timeZone : stored.timezone);
  }, [stored, timezone]);

  async function savePreferences() {
    if (!stored) return;
    const maxTerms = capabilities.data?.maxKeyterms ?? 100;
    const maxLength = capabilities.data?.maxKeytermLength ?? 50;
    if (keyterms.length > maxTerms || keyterms.some((term) => term.length > maxLength)) {
      toast.error(`Use up to ${maxTerms} terms, with no more than ${maxLength} characters each.`);
      return;
    }
    try {
      await save.mutateAsync({
        outputLanguage: outputLanguage ?? stored.outputLanguage,
        timezone: timezone ?? stored.timezone,
        spokenLanguages: selectedLanguages,
        keyterms,
      });
      toast.success("Preferences saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save preferences.");
    }
  }

  return <div className="mx-auto max-w-3xl p-5 py-8 sm:p-8">
    <PageHeader title="Settings" description="Choose how Manan transcribes and organizes your notes." />
    {settings.isPending ? <div className="h-72 animate-pulse rounded-xl bg-muted" /> : settings.isError || !stored ? <Card><CardContent className="p-6"><p role="alert" className="text-sm text-destructive">Couldn’t load your settings.</p><Button className="mt-4" variant="outline" onClick={() => void settings.refetch()}>Retry</Button></CardContent></Card> : <Card><CardContent className="space-y-5 p-5 sm:p-6">
      <label className="block text-sm font-medium">Output language<select className="mt-2 block h-11 w-full rounded-lg border bg-background px-3" value={outputLanguage ?? stored.outputLanguage} onChange={(event) => setOutputLanguage(event.target.value)}><option value="English">English</option><option value="Hindi">हिन्दी</option><option value="Bengali">বাংলা</option></select></label>
      <label className="block text-sm font-medium">Timezone<Input className="mt-2" value={timezone ?? stored.timezone} onChange={(event) => setTimezone(event.target.value)} placeholder="Asia/Kolkata" /></label>
      <label className="block text-sm font-medium">Spoken languages <span className="font-normal text-muted-foreground">(empty means Auto)</span><select multiple className="mt-2 block min-h-32 w-full rounded-lg border bg-background p-2" value={selectedLanguages} onChange={(event) => { const next = [...event.currentTarget.selectedOptions].map((option) => option.value); if (next.length > 12) toast.error("Choose up to 12 spoken languages."); else setSpokenLanguages(next); }}>{languages.map((code) => <option key={code} value={code}>{languageName(code)}{capabilities.data?.streamingLanguages.includes(code) ? " · Live" : " · After recording"}</option>)}</select></label>
      <label className="block text-sm font-medium">Words to recognise<Textarea className="mt-2" rows={3} value={keytermsText ?? stored.keyterms.join(", ")} onChange={(event) => setKeytermsText(event.target.value)} placeholder="Names, medicines, subject terms"/><span className="mt-1 block text-xs font-normal text-muted-foreground">Separate terms with commas. {keyterms.length}/{capabilities.data?.maxKeyterms ?? 100} terms.</span></label>
      <Button onClick={() => void savePreferences()} disabled={save.isPending || capabilities.isPending}>{save.isPending && <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />}Save preferences</Button>
    </CardContent></Card>}
    <section className="mt-6" aria-labelledby="appearance-heading"><h2 id="appearance-heading" className="mb-3 text-lg font-semibold">Appearance</h2><Card><CardContent className="p-5"><label className="block text-sm font-medium">Theme<select aria-label="Theme" className="mt-2 block h-11 w-full rounded-lg border bg-background px-3" value={theme ?? "system"} onChange={(event) => setTheme(event.target.value)}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label></CardContent></Card></section>
    <section className="mt-6" aria-labelledby="calendar-heading"><h2 id="calendar-heading" className="mb-3 text-lg font-semibold">Google Calendar</h2><Card><CardContent className="flex flex-wrap items-center justify-between gap-4 p-5"><div><p className="font-medium">{calendarStatus.isPending ? "Checking connection…" : calendarStatus.isError ? "Connection status unavailable" : calendarStatus.data.connected ? "Connected" : "Not connected"}</p><p className="mt-1 text-sm text-muted-foreground">{calendarStatus.isError ? "Try again to check the account status." : "Connect Calendar to create reminders from your conversations."}</p></div><div className="flex gap-2">{calendarStatus.isError && <Button variant="outline" onClick={() => void calendarStatus.refetch()}>Retry</Button>}{!calendarStatus.data?.connected && <Button variant="outline" onClick={() => calendarConnect.mutate()} disabled={calendarConnect.isPending || calendarStatus.isPending}>{calendarConnect.isPending ? "Connecting…" : "Connect Google Calendar"}</Button>}</div></CardContent></Card></section>
    <div className="mt-8"><h2 className="mb-3 text-lg font-semibold">Account</h2><UserProfile routing="hash" /></div>
  </div>;
}
