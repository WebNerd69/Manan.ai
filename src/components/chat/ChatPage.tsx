"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Plus, Send, Square } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@src/components/ui/button";
import { Card, CardContent } from "@src/components/ui/card";
import { Textarea } from "@src/components/ui/textarea";
import { PageHeader } from "@src/components/layout/PageHeader";
import { MarkdownView } from "@src/components/outputs/MarkdownView";
import { chatMessagesKey, chatSessionsKey, useChatMessages, useChatSessions, useChatStream } from "@src/hooks/useChat";
import { useConversations } from "@src/hooks/useConversations";
import { workspaceSourceHref } from "@src/lib/sourceCitation";
import { conversationId } from "@src/types/client";
import { resolveChatConversationScope } from "@src/lib/chatScope";

const suggestions = ["What formulas did we cover?", "Summarise my recent meetings", "What did the doctor say about timing?"];
export function ChatPage() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const sessions = useChatSessions();
  const conversations = useConversations();
  const [sessionId, setSessionId] = useState("");
  const [scope, setScope] = useState("");
  const [draft, setDraft] = useState("");
  const [pendingUserMessage, setPendingUserMessage] = useState<string>();
  const chat = useChatStream();
  const messages = useChatMessages(sessionId);

  useEffect(() => {
    const stored = sessionStorage.getItem("manan-chat-session");
    const next = stored || crypto.randomUUID();
    sessionStorage.setItem("manan-chat-session", next);
    setSessionId(next);
  }, []);

  useEffect(() => {
    if (!conversations.data) return;
    setScope(resolveChatConversationScope(searchParams.get("conversationId"), conversations.data));
  }, [conversations.data, searchParams]);

  function selectSession(next: string) {
    setSessionId(next);
    sessionStorage.setItem("manan-chat-session", next);
    setPendingUserMessage(undefined);
    chat.cancel();
  }

  function newChat() {
    selectSession(crypto.randomUUID());
    setDraft("");
  }

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || !sessionId || chat.streaming) return;
    setDraft("");
    setPendingUserMessage(content);
    try {
      await chat.send({ message: content, sessionId, ...(scope ? { conversationId: scope } : {}) });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: chatMessagesKey(sessionId) }),
        queryClient.invalidateQueries({ queryKey: chatSessionsKey }),
      ]);
      setPendingUserMessage(undefined);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) toast.error(error instanceof Error ? error.message : "Chat could not complete.");
      setPendingUserMessage(undefined);
      if (!(error instanceof DOMException && error.name === "AbortError")) setDraft(content);
    }
  }

  const history = sessions.data?.sessions ?? [];
  const currentMessages = messages.data ?? [];

  return <div className="mx-auto flex h-[calc(100dvh-4rem)] max-w-6xl flex-col overflow-hidden p-4 sm:p-8">
    <PageHeader title="Chat" description="Ask questions across the notes saved in your App context." action={<div className="flex gap-2"><Button variant="outline" onClick={newChat}><Plus className="size-4" /> New chat</Button>{chat.streaming && <Button variant="outline" onClick={() => { chat.cancel(); setPendingUserMessage(undefined); }}><Square className="size-4"/>Stop</Button>}</div>} />
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-hidden lg:grid-cols-[220px_minmax(0,1fr)]">
      <Card className="min-h-0 min-w-0 overflow-hidden"><CardContent className="flex gap-2 overflow-x-auto p-2 lg:flex-col lg:overflow-y-auto">
        {sessions.isPending ? <div className="h-16 w-full animate-pulse rounded bg-muted" /> : sessions.isError ? <div className="p-3 text-sm text-destructive">Couldn’t load chat history.</div> : history.length === 0 ? <p className="p-3 text-xs text-muted-foreground">Your saved chats will appear here.</p> : history.map((item) => <button key={item.sessionId} onClick={() => selectSession(item.sessionId)} className={`min-h-11 min-w-40 rounded-md px-3 py-2 text-left text-sm lg:min-w-0 ${item.sessionId === sessionId ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/60"}`}><span className="block truncate">{item.lastMessage || "Conversation"}</span><span className="mt-1 block text-[11px]">{new Date(item.latestAt).toLocaleDateString()}</span></button>)}
      </CardContent></Card>

      <Card className="flex min-h-0 min-w-0 flex-col overflow-hidden">
        <CardContent className="flex min-h-0 flex-1 flex-col p-3 sm:p-5">
          <label className="mb-3 flex flex-wrap items-center gap-3 border-b pb-3 text-xs text-muted-foreground">Search scope<select aria-label="Conversation scope" className="h-10 min-w-48 rounded-md border bg-background px-3 text-sm text-foreground" value={scope} onChange={(event) => setScope(event.target.value)}><option value="">All conversations</option>{conversations.data?.map((item) => { const id = conversationId(item); return id ? <option key={id} value={id}>{item.title ?? item.transcript?.text?.split(/\s+/u).slice(0, 8).join(" ") ?? "Conversation"}</option> : null; })}</select></label>
          <div className="min-h-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto overscroll-contain pb-5" aria-live="polite">
            {messages.isPending && sessionId && <div className="space-y-3"><div className="h-14 animate-pulse rounded-lg bg-muted" /><div className="h-20 animate-pulse rounded-lg bg-muted" /></div>}
            {messages.isError && <div className="rounded-lg border p-4 text-sm text-destructive">Couldn’t load messages for this chat. <button className="underline" onClick={() => void messages.refetch()}>Retry</button></div>}
            {!messages.isPending && !messages.isError && currentMessages.length === 0 && !pendingUserMessage && <div className="flex min-h-48 flex-col items-center justify-center gap-4 text-center"><p className="max-w-md text-sm text-muted-foreground">Ask about a class, meeting, brainstorm, or everyday conversation. Answers use saved App context.</p><div className="flex flex-wrap justify-center gap-2">{suggestions.map((suggestion) => <button key={suggestion} className="min-h-11 rounded-full border px-3 text-xs" onClick={() => setDraft(suggestion)}>{suggestion}</button>)}</div></div>}
            {currentMessages.map((message, index) => <article key={String(message._id ?? `${message.createdAt}-${index}`)} className={message.role === "user" ? "ml-auto max-w-[90%] rounded-xl bg-muted p-3 sm:max-w-[80%]" : "max-w-full rounded-xl border p-3 sm:p-4"}><p className="mb-2 text-xs font-medium text-muted-foreground">{message.role === "user" ? "You" : "Manan"}</p><MarkdownView markdown={message.content} />{message.sources && message.sources.length > 0 && <div className="mt-4 border-t pt-3"><p className="mb-2 text-xs font-medium text-muted-foreground">Sources</p><ul className="space-y-1">{message.sources.map((source, sourceIndex) => <li key={`${source.outputId}-${sourceIndex}`}><a href={workspaceSourceHref(source)} className="text-xs text-primary underline underline-offset-2">{source.title}</a></li>)}</ul></div>}</article>)}
            {pendingUserMessage && <><article className="ml-auto max-w-[90%] rounded-xl bg-muted p-3 sm:max-w-[80%]"><p className="mb-2 text-xs font-medium text-muted-foreground">You</p><p className="whitespace-pre-wrap text-sm">{pendingUserMessage}</p></article>{chat.streaming && <article className="rounded-xl border p-3 sm:p-4"><p className="mb-2 text-xs font-medium text-muted-foreground">Manan</p>{chat.streamText ? <MarkdownView markdown={chat.streamText} /> : <p className="text-sm text-muted-foreground">Thinking…</p>}{chat.sources.length > 0 && <ul className="mt-3 space-y-1 border-t pt-3">{chat.sources.map((source) => <li key={source.outputId}><a href={workspaceSourceHref(source)} className="text-xs text-primary underline">{source.title}</a></li>)}</ul>}</article>}</>}
          </div>
          {chat.error && <p role="alert" className="mb-2 text-sm text-destructive">{chat.error}</p>}
          <form className="flex items-end gap-2 border-t pt-3" onSubmit={(event) => void sendMessage(event)}><Textarea className="min-h-12 min-w-0 flex-1 resize-y rounded-lg p-3" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} placeholder="Ask about your conversations…" rows={2} maxLength={10_000} disabled={chat.streaming || !sessionId} /><Button type="submit" size="icon" aria-label="Send message" disabled={chat.streaming || !draft.trim() || !sessionId}>{chat.streaming ? <LoaderCircle className="size-4 animate-spin" /> : <Send className="size-4" />}</Button></form>
        </CardContent>
      </Card>
    </div>
  </div>;
}
