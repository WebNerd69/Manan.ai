"use client";

import { useEffect, useMemo, useState } from "react";
import { UserProfile } from "@clerk/nextjs";
import { useClerkConfigured, useFeatureConfigured } from "@src/providers/clerk-safe";
import { useTheme } from "next-themes";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { PageHeader } from "@src/components/layout/PageHeader";
import { Button } from "@src/components/ui/button";
import { Input } from "@src/components/ui/input";
import { Textarea } from "@src/components/ui/textarea";
import { useCapabilities } from "@src/hooks/useCapabilities";
import { useSaveSettings, useSettings } from "@src/hooks/useSettings";
import { languageName } from "@src/lib/languages";
import { apiRequest } from "@src/lib/apiClient";

export function SettingsPage() {
    const clerkConfigured = useClerkConfigured();
    const calendarConfigured = useFeatureConfigured("googleCalendar");
    const { setTheme, theme } = useTheme();
    const settings = useSettings();
    const capabilities = useCapabilities();
    const save = useSaveSettings();
    const calendarStatus = useQuery({
        queryKey: ["calendar-status"],
        queryFn: () =>
            apiRequest("/api/calendar/status", z.object({ connected: z.boolean() })),
    });
    const calendarConnect = useMutation({
        mutationFn: () =>
            apiRequest("/api/calendar/connect", z.object({ url: z.string().url() })),
        onSuccess: ({ url }) => window.location.assign(url),
        onError: (error) =>
            toast.error(
                error instanceof Error
                    ? error.message
                    : "Could not connect Google Calendar.",
            ),
    });
    const [outputLanguage, setOutputLanguage] = useState<string>();
    const [timezone, setTimezone] = useState<string>();
    const [spokenLanguages, setSpokenLanguages] = useState<string[]>();
    const [languageSearch, setLanguageSearch] = useState("");
    const [keytermsText, setKeytermsText] = useState<string>();
    const stored = settings.data;
    const selectedLanguages = spokenLanguages ?? stored?.spokenLanguages ?? [];
    const keyterms = (keytermsText ?? stored?.keyterms.join(", ") ?? "")
        .split(/[,;\n]/u)
        .map((term) => term.trim())
        .filter(Boolean);
    const languages = useMemo(
        () => [
            "en",
            "hi",
            "bn",
            "af",
            "ar",
            "yue",
            "ca",
            "zh",
            "da",
            "nl",
            "et",
            "fi",
            "fr",
            "gl",
            "de",
            "he",
            "it",
            "ja",
            "ko",
            "mr",
        ],
        [],
    );
    const liveLanguages = new Set([
        "en",
        "hi",
        "af",
        "ar",
        "yue",
        "ca",
        "zh",
        "da",
        "nl",
        "et",
        "fi",
        "fr",
        "gl",
        "de",
        "he",
        "it",
        "ja",
        "ko",
        "mr",
    ]);
    const filteredLanguages = languages.filter((code) =>
        languageName(code).toLowerCase().includes(languageSearch.trim().toLowerCase()),
    );

    useEffect(() => {
        if (stored && timezone === undefined)
            setTimezone(
                stored.timezoneConfigured === false
                    ? Intl.DateTimeFormat().resolvedOptions().timeZone
                    : stored.timezone,
            );
    }, [stored, timezone]);

    async function savePreferences() {
        if (!stored) return;
        const maxTerms = capabilities.data?.maxKeyterms ?? 100;
        const maxLength = capabilities.data?.maxKeytermLength ?? 50;
        if (
            keyterms.length > maxTerms ||
            keyterms.some((term) => term.length > maxLength)
        ) {
            toast.error(
                `Use up to ${maxTerms} terms, with no more than ${maxLength} characters each.`,
            );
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
            toast.error(
                error instanceof Error ? error.message : "Could not save preferences.",
            );
        }
    }

    if (!clerkConfigured) return <div className="mx-auto max-w-3xl p-5 py-8 sm:p-8"><PageHeader title="Settings" description="Choose how Manan transcribes and organizes your notes." /><div className="space-y-3 rounded-xl border p-5 text-sm text-muted-foreground"><p>Authentication key not set. Sign-in is required to load personal settings.</p>{!calendarConfigured && <p>Google Calendar credentials not set. Calendar connect is disabled.</p>}</div></div>;

    return (
        <div className="mx-auto max-w-3xl p-5 py-8 sm:p-8">
            <PageHeader
                title="Settings"
                description="Choose how Manan transcribes and organizes your notes."
            />
            {settings.isPending ? (
                <div className="h-72 animate-pulse rounded-xl border border-foreground/5" />
            ) : settings.isError || !stored ? (
                <div className="rounded-xl border border-foreground/5 p-5">
                    <p role="alert" className="text-sm text-destructive">
                        Couldn’t load your settings.
                    </p>
                    <Button
                        className="mt-4"
                        variant="outline"
                        onClick={() => void settings.refetch()}
                    >
                        Retry
                    </Button>
                </div>
            ) : (
                <div className="space-y-6">
                    <label className="block text-sm font-medium">
                        Output language
                        <select
                            className="mt-2 block h-11 w-full rounded-lg border border-foreground/5 bg-transparent px-3"
                            value={outputLanguage ?? stored.outputLanguage}
                            onChange={(event) => setOutputLanguage(event.target.value)}
                        >
                            {["English", "Hindi", "Bengali", "Hinglish"].map(
                                (language) => (
                                    <option key={language}>{language}</option>
                                ),
                            )}
                        </select>
                    </label>
                    <label className="block text-sm font-medium">
                        Timezone
                        <Input
                            className="mt-2 border-foreground/5 bg-transparent"
                            value={timezone ?? stored.timezone}
                            onChange={(event) => setTimezone(event.target.value)}
                            placeholder="Asia/Kolkata"
                        />
                    </label>
                    <fieldset className="rounded-2xl border border-foreground/5 bg-transparent p-4 sm:p-5">
                        <legend className="px-2 text-sm font-medium">
                            Spoken languages
                        </legend>
                        <Input
                            className="border-foreground/5 bg-transparent"
                            aria-label="Search languages"
                            placeholder="Search languages"
                            value={languageSearch}
                            onChange={(event) => setLanguageSearch(event.target.value)}
                        />
                        <div className="mt-4 flex flex-wrap gap-2">
                            {filteredLanguages.map((code) => {
                                const selected = selectedLanguages.includes(code);
                                return (
                                    <button
                                        type="button"
                                        key={code}
                                        aria-pressed={selected}
                                        onClick={() => {
                                            const next = selected
                                                ? selectedLanguages.filter(
                                                      (item) => item !== code,
                                                  )
                                                : [...selectedLanguages, code];
                                            if (next.length > 12)
                                                toast.error(
                                                    "Choose up to 12 spoken languages.",
                                                );
                                            else setSpokenLanguages(next);
                                        }}
                                        className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors ${selected ? "border-primary bg-transparent text-foreground" : "bg-transparent hover:bg-accent"}`}
                                    >
                                        <span>{languageName(code)}</span>
                                        <span
                                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${liveLanguages.has(code) ? "bg-emerald-900 text-emerald-200" : "bg-muted text-muted-foreground"}`}
                                        >
                                            {liveLanguages.has(code) ? "Live" : "After"}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                        <p className="mt-4 text-xs text-muted-foreground">
                            Pick more than one if people switch languages. Leave empty to
                            auto-detect. “Live” gets captions as you speak; “After”
                            transcribes once you stop.
                        </p>
                    </fieldset>
                    <label className="block text-sm font-medium">
                        Words to recognise
                        <Textarea
                            className="mt-2 border-foreground/5 bg-transparent"
                            rows={3}
                            value={keytermsText ?? stored.keyterms.join(", ")}
                            onChange={(event) => setKeytermsText(event.target.value)}
                            placeholder="Names, medicines, subject terms"
                        />
                        <span className="mt-1 block text-xs font-normal text-muted-foreground">
                            Separate terms with commas. {keyterms.length}/
                            {capabilities.data?.maxKeyterms ?? 100} terms.
                        </span>
                    </label>
                    <Button
                        onClick={() => void savePreferences()}
                        disabled={save.isPending || capabilities.isPending}
                    >
                        {save.isPending && (
                            <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
                        )}
                        Save preferences
                    </Button>
                </div>
            )}
            <section className="mt-6" aria-labelledby="appearance-heading">
                <h2 id="appearance-heading" className="mb-3 text-lg font-semibold">
                    Appearance
                </h2>
                <div className="rounded-xl border border-foreground/5 p-5">
                    <label className="block text-sm font-medium">
                        Theme
                        <select
                            aria-label="Theme"
                            className="mt-2 block h-11 w-full rounded-lg border border-foreground/5 bg-transparent px-3"
                            value={theme ?? "system"}
                            onChange={(event) => setTheme(event.target.value)}
                        >
                            <option value="system">System</option>
                            <option value="light">Light</option>
                            <option value="dark">Dark</option>
                        </select>
                    </label>
                </div>
            </section>
            <section className="mt-6" aria-labelledby="calendar-heading">
                <h2 id="calendar-heading" className="mb-3 text-lg font-semibold">
                    Google Calendar
                </h2>
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-foreground/5 p-5">
                    <div>
                        <p className="font-medium">
                            {calendarStatus.isPending
                                ? "Checking connection…"
                                : calendarStatus.isError
                                  ? "Connection status unavailable"
                                  : calendarStatus.data.connected
                                    ? "Connected"
                                    : "Not connected"}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                            {calendarStatus.isError
                                ? "Try again to check the account status."
                                : "Connect Calendar to create reminders from your conversations."}
                        </p>
                    </div>
                    <div className="flex gap-2">
                        {calendarStatus.isError && (
                            <Button
                                variant="outline"
                                onClick={() => void calendarStatus.refetch()}
                            >
                                Retry
                            </Button>
                        )}
                        {!calendarStatus.data?.connected && (
                            <Button
                                variant="outline"
                                onClick={() => calendarConnect.mutate()}
                                disabled={
                                    calendarConnect.isPending || calendarStatus.isPending || !calendarConfigured
                                }
                            >
                                {calendarConnect.isPending
                                    ? "Connecting…"
                                    : "Connect Google Calendar"}
                            </Button>
                        )}
                    </div>
                </div>
                {!calendarConfigured && <p role="status" className="mt-3 text-sm text-muted-foreground">Google Calendar credentials not set. Calendar connect is disabled.</p>}
            </section>
            <div className="mt-8">
                <h2 className="mb-3 text-lg font-semibold">Account</h2>
            {clerkConfigured ? <UserProfile routing="hash" /> : <p className="rounded-xl border p-4 text-sm text-muted-foreground">Authentication key not set. Account management is unavailable.</p>}
            </div>
        </div>
    );
}
