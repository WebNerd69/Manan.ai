"use client";
import { useState } from "react";
import { Send } from "lucide-react";
import { PageHeader } from "@src/components/layout/PageHeader";
import { Card, CardContent } from "@src/components/ui/card";
export function ChatPage() {
    const [message, setMessage] = useState("");
    return (
        <div className="mx-auto flex h-[calc(100dvh-5rem)] max-w-4xl flex-col p-5 py-8 sm:h-dvh sm:p-8">
            <PageHeader
                title="Chat"
                description="Ask questions about your saved conversations."
            />
            <Card className="flex min-h-0 flex-1 flex-col">
                <CardContent className="flex min-h-0 flex-1 flex-col justify-end p-4">
                    <div className="mb-5 grid gap-2 sm:grid-cols-3">
                        {[
                            "What formulas did we cover?",
                            "Summarise last week's meetings",
                            "What did the doctor say about timing?",
                        ].map((example) => (
                            <button
                                key={example}
                                className="min-h-11 rounded-lg border p-3 text-left text-sm"
                                onClick={() => setMessage(example)}
                            >
                                {example}
                            </button>
                        ))}
                    </div>
                    <form
                        className="flex gap-2"
                        onSubmit={(event) => {
                            event.preventDefault();
                            setMessage("");
                        }}
                    >
                        <textarea
                            className="min-h-11 flex-1 rounded-lg border bg-background p-3 text-sm"
                            value={message}
                            onChange={(event) => setMessage(event.target.value)}
                            placeholder="Ask about your conversations…"
                            rows={2}
                        />
                        <button
                            aria-label="Send"
                            className="size-11 rounded-lg bg-primary text-primary-foreground"
                        >
                            <Send className="mx-auto size-4" />
                        </button>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}
