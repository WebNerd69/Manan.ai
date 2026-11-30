"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Plus, Send, Square, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@src/components/ui/button";
import { Textarea } from "@src/components/ui/textarea";
import { MarkdownView } from "@src/components/outputs/MarkdownView";
import {
    chatMessagesKey,
    chatSessionsKey,
    chatAmendmentsKey,
    revokeChatAmendment,
    useChatAmendments,
    useChatMessages,
    useChatStream,
} from "@src/hooks/useChat";
import { useConversations } from "@src/hooks/useConversations";
import { conversationId } from "@src/types/client";
import { resolveChatConversationScope } from "@src/lib/chatScope";
import { useClerkConfigured, useFeatureConfigured } from "@src/providers/clerk-safe";
import { SourceCitations } from "@src/components/chat/SourceCitations";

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
    const [isNew, setIsNew] = useState(false);
    const [hasSentMessage, setHasSentMessage] = useState(false);
    const [scope, setScope] = useState("");
    const [scopeOpen, setScopeOpen] = useState(false);
    const [notesOpen, setNotesOpen] = useState(false);
    const [undoneAmendmentId, setUndoneAmendmentId] = useState<string>();
    const [draft, setDraft] = useState("");
    const [inputExpanded, setInputExpanded] = useState(false);
    const [suggestionIndex, setSuggestionIndex] = useState(0);
    const [pendingUserMessage, setPendingUserMessage] = useState<string>();
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const messageScrollRef = useRef<HTMLDivElement>(null);
    const shouldFollowLatestRef = useRef(true);
    const newChatIdsRef = useRef(new Set<string>());
    const chat = useChatStream();
    const messages = useChatMessages(sessionId, clerkConfigured, isNew);
    const amendments = useChatAmendments(sessionId, clerkConfigured && (!isNew || hasSentMessage));

    useLayoutEffect(() => {
        shouldFollowLatestRef.current = true;
    }, [sessionId]);

    useLayoutEffect(() => {
        const messageList = messageScrollRef.current;
        if (messageList && shouldFollowLatestRef.current) {
            messageList.scrollTop = messageList.scrollHeight;
        }
    }, [sessionId, messages.data, messages.isPending, pendingUserMessage, chat.streamText, chat.sources, chat.amendment]);

    useEffect(() => {
        if (!chat.title) return;
        queryClient.setQueryData<{ sessions: Array<{ sessionId: string; title: string; updatedAt: string; isNew?: boolean }> }>(chatSessionsKey, (current) => current ? ({ sessions: current.sessions.map((item) => item.sessionId === sessionId ? { ...item, title: chat.title!, isNew: false } : item) }) : current);
    }, [chat.title, queryClient, sessionId]);

    useEffect(() => {
        if (chat.amendment) void queryClient.invalidateQueries({ queryKey: chatAmendmentsKey(sessionId) });
    }, [chat.amendment, queryClient, sessionId]);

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
        const storedSession = sessionStorage.getItem("manan-chat-session");
        const next =
            requestedSession ||
            (isNew
                ? crypto.randomUUID()
                : storedSession || crypto.randomUUID());
        if (isNew) newChatIdsRef.current.add(next);
        const isClientNew = isNew || (!requestedSession && (!storedSession || newChatIdsRef.current.has(next) || sessionStorage.getItem("manan-chat-new-session") === next));
        sessionStorage.setItem("manan-chat-session", next);
        if (isClientNew) sessionStorage.setItem("manan-chat-new-session", next);
        setSessionId(next);
        setIsNew(isClientNew);
        setHasSentMessage(false);
        setDraft("");
        setPendingUserMessage(undefined);
        chat.reset();
        if (isClientNew) {
            void queryClient.cancelQueries({ queryKey: chatSessionsKey });
            queryClient.setQueryData(chatMessagesKey(next), []);
            queryClient.setQueryData<{ sessions: Array<{ sessionId: string; title: string; updatedAt: string; isNew?: boolean }> }>(chatSessionsKey, (current) => ({
                sessions: [{ sessionId: next, title: "New chat", updatedAt: new Date().toISOString(), isNew: true }, ...(current?.sessions ?? []).filter((item) => item.sessionId !== next)],
            }));
        }
        if (isNew) router.replace("/chat");
    }, [chat.reset, queryClient, router, searchParams]);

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
        shouldFollowLatestRef.current = true;
        setDraft("");
        setPendingUserMessage(content);
        setUndoneAmendmentId(undefined);
        try {
            const result = await chat.send({
                message: content,
                sessionId,
                ...(scope ? { conversationId: scope } : {}),
            });
            const createdAt = new Date().toISOString();
            setHasSentMessage(true);
            queryClient.setQueryData<Array<{ _id: string; sessionId: string; role: "user" | "assistant"; content: string; sources?: typeof result.sources; createdAt: string }>>(chatMessagesKey(sessionId), (current) => [
                ...(current ?? []),
                { _id: crypto.randomUUID(), sessionId, role: "user", content, createdAt },
                { _id: crypto.randomUUID(), sessionId, role: "assistant", content: result.answer, sources: result.sources, createdAt },
            ]);
            if (sessionStorage.getItem("manan-chat-new-session") === sessionId) sessionStorage.removeItem("manan-chat-new-session");
            await Promise.all([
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

    function startNewChat() {
        const next = crypto.randomUUID();
        newChatIdsRef.current.add(next);
        sessionStorage.setItem("manan-chat-session", next);
        sessionStorage.setItem("manan-chat-new-session", next);
        setSessionId(next);
        setIsNew(true);
        setHasSentMessage(false);
        setDraft("");
        setUndoneAmendmentId(undefined);
        setPendingUserMessage(undefined);
        chat.reset();
        setScope("");
        void queryClient.cancelQueries({ queryKey: chatSessionsKey });
        queryClient.setQueryData(chatMessagesKey(next), []);
        queryClient.setQueryData<{ sessions: Array<{ sessionId: string; title: string; updatedAt: string; isNew?: boolean }> }>(chatSessionsKey, (current) => ({ sessions: [{ sessionId: next, title: "New chat", updatedAt: new Date().toISOString(), isNew: true }, ...(current?.sessions ?? []).filter((item) => item.sessionId !== next)] }));
        window.requestAnimationFrame(() => inputRef.current?.focus());
    }

    const currentMessages = messages.data ?? [];
    const isNewChat = isNew && currentMessages.length === 0 && !pendingUserMessage;
    const longInput = draft.length > 90;

    if (!clerkConfigured) return <section className="mx-auto max-w-3xl p-6 sm:p-10"><h1 className="text-2xl font-semibold">Chat</h1><p className="mt-3 rounded-xl border p-4 text-sm">Authentication key not set. Sign-in is required to load chat history.</p>{!geminiConfigured && <p className="mt-3 rounded-xl border p-4 text-sm">Google API key not set. Chat is disabled.</p>}</section>;

    return (
        <div className="relative mx-auto flex h-[calc(100dvh-4rem)] max-w-6xl flex-col overflow-hidden p-4 sm:p-8">
            {!geminiConfigured && <p role="status" className="mb-3 rounded-xl border p-3 text-sm">Google API key not set. Chat is disabled.</p>}
            <header className="pointer-events-none absolute right-4 top-4 z-10 sm:right-8 sm:top-8">
                <div className="pointer-events-auto flex items-center gap-2">
                    <Button variant="ghost" className="min-h-11 px-3 text-xs" onClick={startNewChat}><Plus className="mr-1 size-4" />New chat</Button>
                    <div className="relative">
                        <Button variant="ghost" className="min-h-11 px-3 text-xs text-muted-foreground" aria-expanded={notesOpen} onClick={() => setNotesOpen((open) => !open)}>Chat notes ({amendments.data?.amendments.length ?? 0})</Button>
                        {notesOpen && <div className="absolute right-0 top-full mt-2 w-72 max-h-72 overflow-y-auto rounded-xl border bg-popover p-2 text-popover-foreground shadow-lg">
                            {!amendments.data?.amendments.length ? <p className="p-3 text-sm text-muted-foreground">No chat notes yet.</p> : amendments.data.amendments.map((note) => <div key={note.id} className="flex items-start gap-2 border-b p-2 last:border-0"><p className="min-w-0 flex-1 text-xs">{note.instruction}</p><Button variant="ghost" className="min-h-11 px-2 text-xs" onClick={() => void revokeChatAmendment(sessionId, note.id).then(() => queryClient.invalidateQueries({ queryKey: chatAmendmentsKey(sessionId) }))}>Revoke</Button></div>)}
                        </div>}
                    </div>
                    {chat.streaming && (
                    <Button
                        variant="outline"
                        className="pointer-events-auto"
                        onClick={() => {
        chat.reset();
                            setPendingUserMessage(undefined);
                        }}
                    >
                        <Square className="size-4" />
                        Stop
                    </Button>
                )}
                </div>
            </header>
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-hidden">
                <div className="flex min-h-0 min-w-0 flex-col overflow-hidden">
                    <div
                        ref={messageScrollRef}
                        className="min-h-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto overscroll-contain pb-5"
                        aria-live="polite"
                        onScroll={(event) => {
                            const element = event.currentTarget;
                            shouldFollowLatestRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 96;
                        }}
                    >
                        {messages.isPending && sessionId && !isNew && (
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
                                        : "max-w-full p-2 sm:p-3 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto"
                                }
                            >
                                {message.role === "user" && <p className="mb-2 text-xs font-medium text-muted-foreground">You</p>}
                                {message.role === "assistant" && message.sources && <SourceCitations sources={message.sources} />}
                                <MarkdownView markdown={message.content} />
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
                                    <article className="max-w-full p-2 sm:p-3 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto">
                                        <SourceCitations sources={chat.sources} />
                                        {chat.streamText ? (
                                            <MarkdownView markdown={chat.streamText} />
                                        ) : (
                                            <p className="text-sm text-muted-foreground">
                                                Thinking…
                                            </p>
                                        )}
                                    </article>
                                )}
                            </>
                        )}
                        {chat.amendment && chat.amendment.id !== undoneAmendmentId && <div className="mb-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-muted px-3 text-xs text-muted-foreground">Added a note to this chat <button className="min-h-11 underline" onClick={() => { setUndoneAmendmentId(chat.amendment!.id); void revokeChatAmendment(sessionId, chat.amendment!.id).then(() => queryClient.invalidateQueries({ queryKey: chatAmendmentsKey(sessionId) })); }}>Undo</button></div>}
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
