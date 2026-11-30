"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Send, Square, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@src/components/ui/button";
import { Textarea } from "@src/components/ui/textarea";
import { MarkdownView } from "@src/components/outputs/MarkdownView";
import {
    chatMessagesKey,
    chatSessionsKey,
    useChatMessages,
    useChatStream,
} from "@src/hooks/useChat";
import { useConversations } from "@src/hooks/useConversations";
import { workspaceSourceHref } from "@src/lib/sourceCitation";
import { conversationId } from "@src/types/client";
import { resolveChatConversationScope } from "@src/lib/chatScope";
import { useClerkConfigured, useFeatureConfigured } from "@src/providers/clerk-safe";

const suggestions = [
    "What formulas did we cover?",
    "Summarise my recent meetings",
    "What did the doctor say about timing?",
];
export function ChatPage() {
    const clerkConfigured = useClerkConfigured();
    const geminiConfigured = useFeatureConfigured("gemini");
    const queryClient = useQueryClient();
    const searchParams = useSearchParams();
    const router = useRouter();
    const conversations = useConversations(clerkConfigured);
    const [sessionId, setSessionId] = useState("");
    const [scope, setScope] = useState("");
    const [scopeOpen, setScopeOpen] = useState(false);
    const [draft, setDraft] = useState("");
    const [inputExpanded, setInputExpanded] = useState(false);
    const [suggestionIndex, setSuggestionIndex] = useState(0);
    const [pendingUserMessage, setPendingUserMessage] = useState<string>();
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const chat = useChatStream();
    const messages = useChatMessages(sessionId, clerkConfigured);

    useEffect(() => {
        const timer = window.setInterval(() => {
            setSuggestionIndex((current) => (current + 1) % suggestions.length);
        }, 3500);
        return () => window.clearInterval(timer);
    }, []);

    useEffect(() => {
        const input = inputRef.current;
        if (!input) return;
        input.style.height = "48px";
        const contentHeight = input.scrollHeight;
        const expanded = contentHeight > input.clientHeight + 1;
        setInputExpanded(expanded);
        input.style.alignContent = expanded ? "start" : "center";
        input.style.height = `${Math.max(48, Math.min(contentHeight, 240))}px`;
        input.style.overflowY = contentHeight > 240 ? "auto" : "hidden";
    }, [draft]);

    useEffect(() => {
        const requestedSession = searchParams.get("session");
        const isNew = searchParams.get("new") === "1";
        const next =
            requestedSession ||
            (isNew
                ? crypto.randomUUID()
                : sessionStorage.getItem("manan-chat-session") || crypto.randomUUID());
        sessionStorage.setItem("manan-chat-session", next);
        setSessionId(next);
        setDraft("");
        setPendingUserMessage(undefined);
        chat.cancel();
        if (isNew) router.replace("/chat");
    }, [chat.cancel, router, searchParams]);

    useEffect(() => {
        if (!conversations.data) return;
        setScope(
            resolveChatConversationScope(
                searchParams.get("conversationId"),
                conversations.data,
            ),
        );
    }, [conversations.data, searchParams]);

    async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const content = draft.trim();
        if (!content || !sessionId || chat.streaming || !geminiConfigured || !clerkConfigured) return;
        setDraft("");
        setPendingUserMessage(content);
        try {
            await chat.send({
                message: content,
                sessionId,
                ...(scope ? { conversationId: scope } : {}),
            });
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: chatMessagesKey(sessionId) }),
                queryClient.invalidateQueries({ queryKey: chatSessionsKey }),
            ]);
            setPendingUserMessage(undefined);
        } catch (error) {
            if (!(error instanceof DOMException && error.name === "AbortError"))
                toast.error(
                    error instanceof Error ? error.message : "Chat could not complete.",
                );
            setPendingUserMessage(undefined);
            if (!(error instanceof DOMException && error.name === "AbortError"))
                setDraft(content);
        }
    }

    const currentMessages = messages.data ?? [];
    const isNewChat =
        !messages.isPending && currentMessages.length === 0 && !pendingUserMessage;
    const longInput = draft.length > 90;

    if (!clerkConfigured) return <section className="mx-auto max-w-3xl p-6 sm:p-10"><h1 className="text-2xl font-semibold">Chat</h1><p className="mt-3 rounded-xl border p-4 text-sm">Authentication key not set. Sign-in is required to load chat history.</p>{!geminiConfigured && <p className="mt-3 rounded-xl border p-4 text-sm">Google API key not set. Chat is disabled.</p>}</section>;

    return (
        <div className="relative mx-auto flex h-[calc(100dvh-4rem)] max-w-6xl flex-col overflow-hidden p-4 sm:p-8">
            {!geminiConfigured && <p role="status" className="mb-3 rounded-xl border p-3 text-sm">Google API key not set. Chat is disabled.</p>}
            <header className="pointer-events-none absolute right-4 top-4 z-10 sm:right-8 sm:top-8">
                {chat.streaming && (
                    <Button
                        variant="outline"
                        className="pointer-events-auto"
                        onClick={() => {
                            chat.cancel();
                            setPendingUserMessage(undefined);
                        }}
                    >
                        <Square className="size-4" />
                        Stop
                    </Button>
                )}
            </header>
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-hidden">
                <div className="flex min-h-0 min-w-0 flex-col overflow-hidden">
                    <div
                        className="min-h-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto overscroll-contain pb-5"
                        aria-live="polite"
                    >
                        {messages.isPending && sessionId && (
                            <div className="space-y-3">
                                <div className="h-14 animate-pulse rounded-lg bg-muted" />
                                <div className="h-20 animate-pulse rounded-lg bg-muted" />
                            </div>
                        )}
                        {messages.isError && (
                            <div className="rounded-lg border p-4 text-sm text-destructive">
                                Couldn’t load messages for this chat.{" "}
                                <button
                                    className="underline"
                                    onClick={() => void messages.refetch()}
                                >
                                    Retry
                                </button>
                            </div>
                        )}
                        {!messages.isPending &&
                            !messages.isError &&
                            currentMessages.length === 0 &&
                            !pendingUserMessage && <div className="min-h-48" />}
                        {currentMessages.map((message, index) => (
                            <article
                                key={String(
                                    message._id ?? `${message.createdAt}-${index}`,
                                )}
                                className={
                                    message.role === "user"
                                        ? "ml-auto max-w-[90%] rounded-xl bg-muted p-3 sm:max-w-[80%]"
                                        : "max-w-full rounded-xl border p-3 sm:p-4"
                                }
                            >
                                <p className="mb-2 text-xs font-medium text-muted-foreground">
                                    {message.role === "user" ? "You" : "Manan"}
                                </p>
                                <MarkdownView markdown={message.content} />
                                {message.sources && message.sources.length > 0 && (
                                    <div className="mt-4 border-t pt-3">
                                        <p className="mb-2 text-xs font-medium text-muted-foreground">
                                            Sources
                                        </p>
                                        <ul className="space-y-1">
                                            {message.sources.map(
                                                (source, sourceIndex) => (
                                                    <li
                                                        key={`${source.outputId}-${sourceIndex}`}
                                                    >
                                                        <a
                                                            href={workspaceSourceHref(
                                                                source,
                                                            )}
                                                            className="text-xs text-primary underline underline-offset-2"
                                                        >
                                                            {source.title}
                                                        </a>
                                                    </li>
                                                ),
                                            )}
                                        </ul>
                                    </div>
                                )}
                            </article>
                        ))}
                        {pendingUserMessage && (
                            <>
                                <article className="ml-auto max-w-[90%] rounded-xl bg-muted p-3 sm:max-w-[80%]">
                                    <p className="mb-2 text-xs font-medium text-muted-foreground">
                                        You
                                    </p>
                                    <p className="whitespace-pre-wrap text-sm">
                                        {pendingUserMessage}
                                    </p>
                                </article>
                                {chat.streaming && (
                                    <article className="rounded-xl border p-3 sm:p-4">
                                        <p className="mb-2 text-xs font-medium text-muted-foreground">
                                            Manan
                                        </p>
                                        {chat.streamText ? (
                                            <MarkdownView markdown={chat.streamText} />
                                        ) : (
                                            <p className="text-sm text-muted-foreground">
                                                Thinking…
                                            </p>
                                        )}
                                        {chat.sources.length > 0 && (
                                            <ul className="mt-3 space-y-1 border-t pt-3">
                                                {chat.sources.map((source) => (
                                                    <li key={source.outputId}>
                                                        <a
                                                            href={workspaceSourceHref(
                                                                source,
                                                            )}
                                                            className="text-xs text-primary underline"
                                                        >
                                                            {source.title}
                                                        </a>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </article>
                                )}
                            </>
                        )}
                    </div>
                    {chat.error && (
                        <p role="alert" className="mb-2 text-sm text-destructive">
                            {chat.error}
                        </p>
                    )}
                    <div
                        className={`flex flex-col items-center justify-center shrink-0 transition-transform duration-500 ease-in-out ${isNewChat ? "-translate-y-[34vh]" : "translate-y-0"}`}
                    >
                        {isNewChat && (
                            <h1 className="mb-6 text-center text-2xl font-semibold tracking-tight">
                                Where should we begin?
                            </h1>
                        )}
                        <form
                            className={`grid w-[70%] items-center gap-2 rounded-[28px] bg-accent py-2 px-3 ${longInput ? "grid-cols-1 py-3" : "grid-cols-[1fr_10fr_1fr]"}`}
                            onSubmit={(event) => void sendMessage(event)}
                        >
                            <Textarea
                                ref={inputRef}
                                className={`!min-h-8 max-h-60 min-w-0 mx-auto resize-none overflow-y-hidden rounded-lg border-none bg-transparent text-base font-medium leading-6 outline-none ring-0 focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-transparent focus:outline-none focus:ring-0 focus:ring-offset-0 ${longInput ? "w-4/5 px-3" : "col-start-2 row-start-1 w-full px-3"}`}
                                style={{
                                    height: "48px",
                                    alignContent: inputExpanded ? "start" : "center",
                                }}
                                value={draft}
                                onChange={(event) => setDraft(event.target.value)}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter" && !event.shiftKey) {
                                        event.preventDefault();
                                        event.currentTarget.form?.requestSubmit();
                                    }
                                }}
                                placeholder={suggestions[suggestionIndex]}
                                rows={1}
                                maxLength={10_000}
                                disabled={chat.streaming || !sessionId || !geminiConfigured}
                            />
                            <div
                                className={
                                    longInput
                                        ? "flex w-full items-center justify-between"
                                        : "contents"
                                }
                            >
                                <div
                                    className={`relative shrink-0 ${longInput ? "" : "col-start-1 row-start-1"}`}
                                >
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label="Chat scope"
                                        aria-expanded={scopeOpen}
                                        title="Chat scope"
                                        onClick={() => setScopeOpen((open) => !open)}
                                        className="size-10 rounded-xl bg-transparent cursor-pointer"
                                    >
                                        <SlidersHorizontal className="size-4" />
                                    </Button>
                                    {scopeOpen && (
                                        <div className="absolute bottom-full left-0 z-20 mb-2 max-h-64 min-w-56 overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setScope("");
                                                    setScopeOpen(false);
                                                }}
                                                className={`w-full rounded-md px-3 py-2 text-left text-sm hover:bg-accent ${scope === "" ? "bg-accent" : ""}`}
                                            >
                                                All conversations
                                            </button>
                                            {conversations.data?.map((item) => {
                                                const id = conversationId(item);
                                                if (!id) return null;
                                                const title =
                                                    item.title ??
                                                    item.transcript?.text
                                                        ?.split(/\s+/u)
                                                        .slice(0, 8)
                                                        .join(" ") ??
                                                    "Conversation";
                                                return (
                                                    <button
                                                        key={id}
                                                        type="button"
                                                        onClick={() => {
                                                            setScope(id);
                                                            setScopeOpen(false);
                                                        }}
                                                        className={`w-full truncate rounded-md px-3 py-2 text-left text-sm hover:bg-accent ${scope === id ? "bg-accent" : ""}`}
                                                    >
                                                        {title}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                                <Button
                                    type="submit"
                                    size="icon"
                                    aria-label="Send message"
                                    disabled={
                                        chat.streaming || !draft.trim() || !sessionId
                                    }
                                    className={
                                        longInput
                                            ? "size-10 justify-self-end rounded-full"
                                            : "col-start-3 row-start-1 size-10 justify-self-end rounded-full"
                                    }
                                >
                                    {chat.streaming ? (
                                        <LoaderCircle className="size-4 animate-spin" />
                                    ) : (
                                        <Send className="size-4" />
                                    )}
                                </Button>
                            </div>
                        </form>
                        <p className="mt-2 text-center text-xs text-muted-foreground">
                            Ask about a class, meeting, brainstorm, or everyday
                            conversation. Answers use saved App context.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
