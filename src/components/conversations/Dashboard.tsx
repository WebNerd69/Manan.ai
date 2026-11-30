"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Search, Plus, Clock3 } from "lucide-react";
import { Button } from "@src/components/ui/button";
import { Card, CardContent } from "@src/components/ui/card";
import { PageHeader } from "@src/components/layout/PageHeader";
import { useConversations } from "@src/hooks/useConversations";
import { conversationId } from "@src/types/client";
import { copy } from "@src/lib/copy";
import { TodayBubble } from "@src/components/today/TodayBubble";
import { useClerkConfigured } from "@src/providers/clerk-safe";
const categoryLabel: Record<string, string> = {
    classroom: "Classroom",
    workMeeting: "Work meeting",
    brainstorming: "Brainstorm",
    dayToDay: "Day-to-day",
};
const statusLabel: Record<string, string> = {
    running: "In progress",
    awaiting_category: "Choose category",
    needs_review: "Needs review",
    completed: "Ready",
    failed: "Failed",
    insufficient_transcript: "Too short",
    created: "New",
};
const categories = [
    { id: "all", label: "All" },
    { id: "classroom", label: "Classroom" },
    { id: "workMeeting", label: "Work meeting" },
    { id: "brainstorming", label: "Brainstorming" },
    { id: "dayToDay", label: "Day-to-day" },
] as const;
export function Dashboard() {
    const clerkConfigured = useClerkConfigured();
    const conversations = useConversations(clerkConfigured);
    const [query, setQuery] = useState("");
    const [category, setCategory] = useState<(typeof categories)[number]["id"]>("all");
    const rows = useMemo(
        () =>
            (conversations.data ?? []).filter((item) =>
                (category === "all" || item.category === category) &&
                `${item.title ?? ""} ${item.transcript?.text ?? ""} ${categoryLabel[item.category ?? ""] ?? ""}`
                    .toLowerCase()
                    .includes(query.toLowerCase()),
            ),
        [category, conversations.data, query],
    );
    if (!clerkConfigured) return <div className="mx-auto max-w-5xl px-5 pt-8 pb-28 sm:px-8"><PageHeader title="Your conversations" description="A thoughtful record of what you learn, decide and explore." /><Card><CardContent className="p-6 text-sm text-muted-foreground">Authentication key not set. Sign-in is required to load saved conversations.</CardContent></Card></div>;
    return (
        <div className="mx-auto max-w-5xl px-5 pt-8 pb-28 sm:px-8 sm:pt-8 sm:pb-28">
            <PageHeader
                title="Your conversations"
                description="A thoughtful record of what you learn, decide and explore."
                action={
                    <Link
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
                        href="/record"
                    >
                        <Plus className="size-4" /> New recording
                    </Link>
                }
            />
            <label className="mb-5 flex h-11 items-center gap-2 rounded-lg border bg-card px-3 text-muted-foreground">
                <Search className="size-4" />
                <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search conversations"
                    className="w-full bg-transparent text-sm text-foreground outline-none"
                />
            </label>
            <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Filter conversations by category">
                {categories.map((item) => (
                    <button
                        key={item.id}
                        type="button"
                        aria-pressed={category === item.id}
                        onClick={() => setCategory(item.id)}
                        className={`min-h-11 rounded-full border px-4 text-sm transition-colors ${category === item.id ? "border-primary bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/50"}`}
                    >
                        {item.label}
                    </button>
                ))}
            </div>
            {conversations.isPending ? (
                <div className="grid gap-3">
                    {[1, 2, 3].map((item) => (
                        <div
                            key={item}
                            className="h-24 animate-pulse rounded-xl bg-muted"
                        />
                    ))}
                </div>
            ) : conversations.isError ? (
                <Card>
                    <CardContent className="p-5 text-sm text-destructive">
                        Couldn’t load conversations. Refresh to try again.
                    </CardContent>
                </Card>
            ) : rows.length === 0 ? (
                <Card>
                    <CardContent className="flex flex-col items-center p-10 text-center">
                        <p className="font-medium">{query ? "No matches" : copy.empty}</p>
                        <p className="mt-2 text-sm text-muted-foreground">
                                {query || category !== "all"
                                ? "Try another search."
                                : "Your notes will appear here after processing."}
                        </p>
                        {!query && category === "all" && (
                            <Link
                                className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
                                href="/record"
                            >
                                Record your first conversation
                            </Link>
                        )}
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-3">
                    {rows.map((item) => {
                        const id = conversationId(item);
                        const title =
                            item.title ||
                            item.transcript?.text?.split(/\s+/u).slice(0, 9).join(" ") ||
                            "Untitled conversation";
                        const date = item.recordedAt ?? item.createdAt;
                        return (
                            <Link
                                key={id}
                                href={
                                    id ? `/conversations/${encodeURIComponent(id)}` : "#"
                                }
                            >
                                <Card className="transition-colors hover:bg-accent/50">
                                    <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                                        <div className="min-w-0">
                                            <p className="truncate font-medium">
                                                {title}
                                            </p>
                                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                                {item.category && (
                                                    <span className="rounded-full border px-2 py-0.5">
                                                        {categoryLabel[item.category]}
                                                    </span>
                                                )}
                                                {item.language && (
                                                    <span>{item.language}</span>
                                                )}
                                                {date && (
                                                    <span className="inline-flex items-center gap-1">
                                                        <Clock3 className="size-3" />
                                                        {new Date(
                                                            date,
                                                        ).toLocaleDateString()}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <span className="rounded-full bg-muted px-2.5 py-1 text-xs">
                                            {statusLabel[item.status ?? "created"]}
                                        </span>
                                    </CardContent>
                                </Card>
                            </Link>
                        );
                    })}
                </div>
            )}
            <TodayBubble />
        </div>
    );
}
