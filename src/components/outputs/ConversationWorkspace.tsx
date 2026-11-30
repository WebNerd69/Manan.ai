"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { ArrowLeft, Copy, Download, LoaderCircle, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@src/lib/apiClient";
import { useConversation, useOutputs, queryKeys } from "@src/hooks/useConversations";
import { useRunStream } from "@src/hooks/useRunStream";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@src/components/layout/PageHeader";
import { Button } from "@src/components/ui/button";
import { Card, CardContent } from "@src/components/ui/card";
import { Textarea } from "@src/components/ui/textarea";
import { StructuredOutputRenderer } from "./StructuredOutputRenderer";
import { TaskList } from "./workMeeting/TaskList";
import { TradeList } from "./dayToDay/TradeList";
import { ThingsToRememberRenderer } from "./dayToDay/ThingsToRememberRenderer";
import { ThingsToRememberSchema } from "@src/types/dayToDay";
import { ConversationReminders } from "@src/components/reminders/ConversationReminders";
import { RunProgress } from "./RunProgress";
import { ApiError } from "@src/lib/apiClient";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@src/components/ui/dropdown-menu";

const RunResponseSchema = z
    .object({ runId: z.string(), status: z.string() })
    .passthrough();
const categories = [
    { id: "classroom", label: "Classroom" },
    { id: "workMeeting", label: "Work meeting" },
    { id: "brainstorming", label: "Brainstorming" },
    { id: "dayToDay", label: "Day to day" },
] as const;
const subCategoryLabels: Record<string, string> = {
    doctorsAppointment: "Doctor visit",
    medicalShop: "Medicine notes",
    economic: "Buy and sell list",
};
const categoryOutputOrder: Record<string, string[]> = {
    classroom: [
        "summarySynthesizerAgent",
        "classOverviewGenAgent",
        "lectureSummaryGenAgent",
        "relatedFormulaDerivationProviderAgent",
        "importantConceptsExplainerAgent",
        "mindmapGenAgent",
        "flashcardGenAgent",
        "flowchartGenAgent",
        "graphGenAgent",
        "textResourceResearchAgent",
        "videoResourceResearchAgent",
    ],
    workMeeting: [
        "meetingSummarizerAgent",
        "toDoListGenAgent",
        "workMeetingTechResearcherAgent",
        "workMeetingImportantDatesCollectorAgent",
    ],
    brainstorming: [
        "summaryGenAgent",
        "brainstormingTechResearcherAgent",
        "similarProductsResearcherAgent",
        "suggestionAgent",
    ],
    dayToDay: [
        "dayToDaySummaryGenAgent",
        "thingsToRememberAgent",
        "summarizerAgent",
        "noteTakerAgent",
        "medicineResearchAgent",
        "listMakerAgent",
    ],
};
const dayToDayOutputs: Record<string, string[]> = {
    doctorsAppointment: [
        "dayToDaySummaryGenAgent",
        "thingsToRememberAgent",
        "noteTakerAgent",
        "medicineResearchAgent",
    ],
    medicalShop: [
        "dayToDaySummaryGenAgent",
        "thingsToRememberAgent",
        "noteTakerAgent",
        "medicineResearchAgent",
    ],
    economic: ["dayToDaySummaryGenAgent", "thingsToRememberAgent", "listMakerAgent"],
};
const outputTabLabels: Record<string, string> = {
    dayToDaySummaryGenAgent: "Summary",
    thingsToRememberAgent: "Things to remember",
    noteTakerAgent: "Medicine notes",
    medicineResearchAgent: "Medicine info",
    listMakerAgent: "Buy and sell list",
};

export function ConversationWorkspace({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const router = useRouter();
    const searchParams = useSearchParams();
    const conversation = useConversation(id);
    const outputs = useOutputs(id);
    const [active, setActive] = useState<string>();
    const [resuming, setResuming] = useState(false);
    const [categoryChosen, setCategoryChosen] = useState(false);
    const [showTranscript, setShowTranscript] = useState(false);
    const [transcriptDraft, setTranscriptDraft] = useState("");
    const [savingTranscript, setSavingTranscript] = useState(false);
    const [rerunning, setRerunning] = useState(false);
    const data = conversation.data;
    const runId = data?.activeRunId ?? data?.latestRunId;
    const run = useRunStream(id, runId, Boolean(runId));
    const orderedOutputs = useMemo(() => {
        let categoryOutputs = (outputs.data ?? []).filter(
            (item) =>
                !data?.category || !item.category || item.category === data.category,
        );
        const subCategoryNodes = data?.subCategory
            ? dayToDayOutputs[data.subCategory]
            : undefined;
        if (data?.category === "dayToDay" && subCategoryNodes)
            categoryOutputs = categoryOutputs.filter((item) =>
                subCategoryNodes.includes(item.nodeId),
            );
        const order = categoryOutputOrder[data?.category ?? ""] ?? [];
        return [...categoryOutputs].sort((a, b) => {
            const left = order.indexOf(a.nodeId);
            const right = order.indexOf(b.nodeId);
            return (
                (left < 0 ? Number.MAX_SAFE_INTEGER : left) -
                (right < 0 ? Number.MAX_SAFE_INTEGER : right)
            );
        });
    }, [data?.category, data?.subCategory, outputs.data]);
    const selected =
        orderedOutputs.find((item) => item.nodeId === active) ?? orderedOutputs[0];
    const rememberOutput = orderedOutputs.find(
        (item) => item.nodeId === "thingsToRememberAgent",
    );
    const structuredMedicalSummary =
        data?.subCategory === "doctorsAppointment"
            ? outputs.data?.find((item) => item.nodeId === "summarizerAgent")
            : undefined;
    const dayToDayMergedOutput = outputs.data?.find(
        (item) => item.nodeId === "dayToDayMdMergerContextGenAgent",
    );
    const rememberData = ThingsToRememberSchema.safeParse(rememberOutput?.structured);
    const importantThings = rememberData.success && rememberData.data.highlighted;
    const eventCategory = [...run.events]
        .reverse()
        .find((event) => event.type === "classification:result");
    const currentCategory =
        eventCategory?.type === "classification:result"
            ? eventCategory.payload.category
            : data?.category;
    const completedEvent = [...run.events]
        .reverse()
        .find((event) => event.type === "run:completed");
    const runCompleted = Boolean(completedEvent);
    const completedStatus =
        completedEvent?.type === "run:completed"
            ? completedEvent.payload.status
            : undefined;
    useEffect(() => setCategoryChosen(false), [runId]);
    useEffect(
        () => setTranscriptDraft(data?.transcript?.text ?? ""),
        [data?.transcript?.text],
    );
    useEffect(() => {
        const requestedNode = searchParams.get("nodeId");
        if (
            requestedNode &&
            orderedOutputs.some((item) => item.nodeId === requestedNode)
        ) {
            setActive(requestedNode);
            setShowTranscript(false);
        }
    }, [orderedOutputs, searchParams]);
    const awaitingCategory = data?.status === "awaiting_category" && !categoryChosen;
    const isRunning =
        data?.status === "running" ||
        run.state === "connected" ||
        run.state === "connecting";

    if (conversation.isPending)
        return (
            <div className="mx-auto max-w-5xl p-6">
                <div className="h-7 w-64 animate-pulse rounded bg-muted" />
                <div className="mt-6 h-60 animate-pulse rounded-xl bg-muted" />
            </div>
        );
    if (conversation.isError || !data) {
        const message =
            conversation.error instanceof Error
                ? conversation.error.message
                : "The conversation could not be loaded.";
        return (
            <div className="mx-auto max-w-3xl p-6">
                <Card>
                    <CardContent className="space-y-3 p-6">
                        <p>{message}</p>
                        <Button
                            variant="outline"
                            onClick={() => void conversation.refetch()}
                        >
                            Try again
                        </Button>
                    </CardContent>
                </Card>
            </div>
        );
    }

    const exportMarkdown = selected
        ? data.category === "dayToDay"
            ? (dayToDayMergedOutput?.markdown ?? selected.markdown)
            : selected.markdown
        : "";
    const download = () => {
        if (!selected) return;
        const url = URL.createObjectURL(
            new Blob([exportMarkdown], { type: "text/markdown" }),
        );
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
            await apiRequest(
                `/api/conversations/${encodeURIComponent(id)}/run`,
                RunResponseSchema,
                {
                    method: "POST",
                    body: JSON.stringify({ runId, category }),
                },
            );
            await queryClient.invalidateQueries({ queryKey: queryKeys.conversation(id) });
            setCategoryChosen(true);
            run.reattach();
        } catch (error) {
            toast.error(
                error instanceof Error ? error.message : "Could not resume this run.",
            );
            if (run.state !== "connected") run.reattach();
        } finally {
            setResuming(false);
        }
    }

    async function saveTranscriptAndRerun() {
        setSavingTranscript(true);
        try {
            await apiRequest(
                `/api/conversations/${encodeURIComponent(id)}/transcript`,
                z
                    .object({ transcript: z.object({ text: z.string() }).passthrough() })
                    .passthrough(),
                {
                    method: "PATCH",
                    body: JSON.stringify({ text: transcriptDraft.trim() }),
                },
            );
            await apiRequest(
                `/api/conversations/${encodeURIComponent(id)}/run`,
                RunResponseSchema,
                { method: "POST", body: JSON.stringify({}) },
            );
            await queryClient.invalidateQueries({ queryKey: queryKeys.conversation(id) });
            await queryClient.invalidateQueries({ queryKey: queryKeys.outputs(id) });
            toast.success("Transcript saved and processing restarted.");
            router.refresh();
        } catch (error) {
            toast.error(
                error instanceof Error
                    ? error.message
                    : "Could not save and rerun this transcript.",
            );
            if (run.state !== "connected") run.reattach();
        } finally {
            setSavingTranscript(false);
        }
    }

    async function rerun(category?: (typeof categories)[number]["id"]) {
        setRerunning(true);
        try {
            await apiRequest(
                `/api/conversations/${encodeURIComponent(id)}/run`,
                RunResponseSchema,
                {
                    method: "POST",
                    body: JSON.stringify(category ? { category } : {}),
                },
            );
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: queryKeys.conversation(id) }),
                queryClient.invalidateQueries({ queryKey: queryKeys.outputs(id) }),
            ]);
            toast.success(
                category
                    ? `Re-processing as ${categories.find((item) => item.id === category)?.label}.`
                    : "Re-processing this conversation.",
            );
        } catch (error) {
            if (error instanceof ApiError && error.status === 409 && error.runId) {
                await queryClient.invalidateQueries({
                    queryKey: queryKeys.conversation(id),
                });
                toast.info("A run is already active. Attached this workspace to it.");
            } else {
                toast.error(
                    error instanceof Error
                        ? error.message
                        : "Could not start another run.",
                );
            }
        } finally {
            setRerunning(false);
        }
    }

    const canRerun = !isRunning && !awaitingCategory && data.status !== "created";

    return (
        <div className="mx-auto max-w-6xl p-5 py-8 sm:p-8">
            <Link
                href="/dashboard"
                className="mb-5 inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground"
            >
                <ArrowLeft className="size-4" /> All conversations
            </Link>
            <PageHeader
                title={
                    data.title ??
                    data.transcript?.text?.split(/\s+/u).slice(0, 8).join(" ") ??
                    "Conversation"
                }
                description={[
                    data.category ?? "Unclassified",
                    data.subCategory
                        ? (subCategoryLabels[data.subCategory] ?? data.subCategory)
                        : undefined,
                    data.status ?? "created",
                ]
                    .filter(Boolean)
                    .join(" · ")}
                action={
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            size="icon"
                            aria-label="Copy Markdown"
                            disabled={!selected}
                            onClick={async () => {
                                await navigator.clipboard.writeText(exportMarkdown);
                                toast.success("Copied");
                            }}
                        >
                            <Copy className="size-4" />
                        </Button>
                        <Button
                            variant="outline"
                            size="icon"
                            aria-label="Download Markdown"
                            disabled={!selected}
                            onClick={download}
                        >
                            <Download className="size-4" />
                        </Button>
                        {canRerun && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant="outline"
                                        aria-label="Open processing actions"
                                        disabled={rerunning}
                                    >
                                        {rerunning ? (
                                            <LoaderCircle className="size-4 animate-spin" />
                                        ) : (
                                            <RotateCcw className="size-4" />
                                        )}
                                        <span className="hidden sm:inline">Re-run</span>
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem onSelect={() => void rerun()}>
                                        Re-run
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuLabel>
                                        Re-run as another category
                                    </DropdownMenuLabel>
                                    {categories
                                        .filter(
                                            (category) => category.id !== data.category,
                                        )
                                        .map((category) => (
                                            <DropdownMenuItem
                                                key={category.id}
                                                onSelect={() => void rerun(category.id)}
                                            >
                                                {category.label}
                                            </DropdownMenuItem>
                                        ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </div>
                }
            />

            {outputs.isError && (
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-50">
                    <span>
                        {outputs.error instanceof Error
                            ? `Outputs could not load: ${outputs.error.message}`
                            : "Outputs could not load yet."}
                    </span>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void outputs.refetch()}
                    >
                        Retry outputs
                    </Button>
                </div>
            )}

            {runId && (
                <Card className="mb-5">
                    <CardContent className="p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="font-medium">Processing status</h2>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    {awaitingCategory
                                        ? "Choose a category to continue."
                                        : isRunning
                                          ? "The run continues in the background. This stream reconnects and replays missed events."
                                          : `Run ${data.status ?? "status unavailable"}`}
                                </p>
                            </div>
                            <div
                                className="flex items-center gap-2 text-sm text-muted-foreground"
                                aria-live="polite"
                            >
                                {isRunning && (
                                    <LoaderCircle className="size-4 animate-spin" />
                                )}
                                {run.state === "error"
                                    ? "Reconnecting…"
                                    : run.state === "connected"
                                      ? "Live updates"
                                      : run.state === "closed"
                                        ? "Run stream closed"
                                        : "Connecting…"}
                            </div>
                        </div>
                        {awaitingCategory && (
                            <div className="mt-4 flex flex-wrap gap-2">
                                {categories.map((category) => (
                                    <Button
                                        key={category.id}
                                        variant="outline"
                                        disabled={resuming}
                                        onClick={() => void chooseCategory(category.id)}
                                    >
                                        {resuming && (
                                            <LoaderCircle className="size-4 animate-spin" />
                                        )}
                                        {category.label}
                                    </Button>
                                ))}
                            </div>
                        )}
                        <RunProgress
                            events={run.events}
                            category={currentCategory}
                            awaitingCategory={awaitingCategory}
                            completed={runCompleted}
                            runStatus={completedStatus}
                        />
                    </CardContent>
                </Card>
            )}

            <div className="grid gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
                <Card>
                    <CardContent className="p-2">
                        <button
                            onClick={() => setShowTranscript(true)}
                            className={`mb-1 min-h-11 w-full rounded-md px-3 text-left text-sm ${showTranscript ? "bg-accent font-medium" : "text-muted-foreground hover:bg-accent/60"}`}
                        >
                            Transcript
                        </button>
                        {orderedOutputs.map((item) => (
                            <button
                                key={item.nodeId}
                                onClick={() => {
                                    setActive(item.nodeId);
                                    setShowTranscript(false);
                                }}
                                className={`mb-1 flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-3 text-left text-sm ${!showTranscript && selected?.nodeId === item.nodeId ? "bg-accent font-medium" : "text-muted-foreground hover:bg-accent/60"}`}
                            >
                                <span>{outputTabLabels[item.nodeId] ?? item.title}</span>
                                {item.nodeId === "thingsToRememberAgent" &&
                                    importantThings && (
                                        <span className="rounded-full border border-amber-700/40 px-2 py-0.5 text-[10px] font-semibold text-amber-950 dark:border-amber-300/50 dark:text-amber-100">
                                            Important
                                        </span>
                                    )}
                            </button>
                        ))}
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="h-[90vh] overflow-y-auto p-5 sm:p-8">
                        {isRunning && (
                            <div className="mb-5 rounded-lg bg-muted p-3 text-sm">
                                Processing continues while you navigate away. New outputs
                                appear here as the run progresses.
                            </div>
                        )}
                        {showTranscript ? (
                            <section>
                                <h2 className="mb-3 text-xl font-semibold">Transcript</h2>
                                <Textarea
                                    aria-label="Conversation transcript"
                                    disabled={isRunning || savingTranscript}
                                    className="min-h-[50vh] text-sm leading-7 disabled:opacity-60"
                                    value={transcriptDraft}
                                    onChange={(event) =>
                                        setTranscriptDraft(event.target.value)
                                    }
                                />
                                <Button
                                    className="mt-3"
                                    onClick={() => void saveTranscriptAndRerun()}
                                    disabled={
                                        isRunning ||
                                        savingTranscript ||
                                        !transcriptDraft.trim() ||
                                        transcriptDraft.trim() ===
                                            (data.transcript?.text ?? "")
                                    }
                                >
                                    {savingTranscript && (
                                        <LoaderCircle className="size-4 animate-spin" />
                                    )}
                                    {isRunning
                                        ? "Wait for processing to finish"
                                        : "Save and re-run"}
                                </Button>
                            </section>
                        ) : selected ? (
                            <>
                                <h2 className="mb-6 text-xl font-semibold">
                                    {selected.nodeId === "dayToDaySummaryGenAgent"
                                        ? "Summary"
                                        : selected.title}
                                </h2>
                                {selected.nodeId === "medicineResearchAgent" && (
                                    <p className="mb-5 rounded-lg border border-amber-500/40 bg-amber-50 p-4 font-semibold text-amber-950 dark:bg-amber-950 dark:text-amber-50">
                                        Confirm with your doctor or pharmacist.
                                    </p>
                                )}
                                {selected.nodeId === "dayToDaySummaryGenAgent" &&
                                    importantThings &&
                                    rememberOutput && (
                                        <div className="mb-6">
                                            <ThingsToRememberRenderer
                                                structured={rememberOutput.structured}
                                                callout
                                            />
                                        </div>
                                    )}
                                {selected.nodeId === "thingsToRememberAgent" ? (
                                    <ThingsToRememberRenderer
                                        structured={selected.structured}
                                    />
                                ) : selected.nodeId === "listMakerAgent" &&
                                  selected.outputId ? (
                                    <TradeList
                                        key={selected.outputId}
                                        conversationId={id}
                                        outputId={selected.outputId}
                                    />
                                ) : (
                                    <StructuredOutputRenderer
                                        nodeId={selected.nodeId}
                                        structured={selected.structured}
                                        markdown={selected.markdown}
                                        sources={selected.sources}
                                    />
                                )}
                                {selected.nodeId === "dayToDaySummaryGenAgent" &&
                                    structuredMedicalSummary && (
                                        <section className="mt-8 border-t pt-6">
                                            <h3 className="mb-4 text-lg font-semibold">
                                                Structured medical summary
                                            </h3>
                                            <StructuredOutputRenderer
                                                nodeId={structuredMedicalSummary.nodeId}
                                                structured={
                                                    structuredMedicalSummary.structured
                                                }
                                                markdown={
                                                    structuredMedicalSummary.markdown
                                                }
                                                sources={structuredMedicalSummary.sources}
                                            />
                                        </section>
                                    )}
                                {selected.sources.length > 0 &&
                                    ![
                                        "textResourceResearchAgent",
                                        "videoResourceResearchAgent",
                                        "workMeetingTechResearcherAgent",
                                        "brainstormingTechResearcherAgent",
                                        "similarProductsResearcherAgent",
                                        "medicineResearchAgent",
                                        "thingsToRememberAgent",
                                    ].includes(selected.nodeId) && (
                                        <div className="mt-6 border-t pt-4">
                                            <h3 className="mb-2 text-sm font-medium">
                                                Sources
                                            </h3>
                                            <ul className="space-y-2">
                                                {selected.sources.map((source, index) => {
                                                    let safeUrl: URL | undefined;
                                                    try {
                                                        safeUrl = new URL(source);
                                                    } catch {
                                                        safeUrl = undefined;
                                                    }
                                                    return safeUrl &&
                                                        ["https:", "http:"].includes(
                                                            safeUrl.protocol,
                                                        ) ? (
                                                        <li key={`${source}-${index}`}>
                                                            <a
                                                                href={safeUrl.toString()}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="break-all text-sm text-primary underline"
                                                            >
                                                                {safeUrl.hostname}
                                                                {safeUrl.pathname}
                                                            </a>
                                                        </li>
                                                    ) : null;
                                                })}
                                            </ul>
                                        </div>
                                    )}
                                {selected.flags.length > 0 && (
                                    <div className="mt-8 border-t pt-4">
                                        <h3 className="mb-2 text-sm font-medium">
                                            Please review
                                        </h3>
                                        <div className="flex flex-wrap gap-2">
                                            {selected.flags.map((flag, index) => (
                                                <span
                                                    key={index}
                                                    title={flag.reason}
                                                    className="rounded-full bg-amber-100 px-3 py-1 text-xs text-amber-900 dark:bg-amber-900 dark:text-amber-50"
                                                >
                                                    {flag.type}: {flag.text}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </>
                        ) : (
                            <p className="text-sm text-muted-foreground">
                                {isRunning
                                    ? "No outputs are available yet. They will appear here as agents finish."
                                    : "No outputs are available."}
                            </p>
                        )}
                    </CardContent>
                </Card>
            </div>
            {data.category === "workMeeting" && (
                <div className="mt-5">
                    <TaskList conversationId={id} />
                </div>
            )}
            <ConversationReminders conversationId={id} />
        </div>
    );
}
