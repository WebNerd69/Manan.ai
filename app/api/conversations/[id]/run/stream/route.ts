import { NextResponse } from "next/server";
import { requireUser } from "@/setups/auth/clerk.setup";
import { getConversation } from "@/repositories/conversations.repository";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { jsonError } from "@/services/http/response.service";
import { listRunEventsAfter } from "@/services/runs/runEvents.service";

const encoder = new TextEncoder();
const TERMINAL_RUN_STATUSES = new Set(["completed", "needs_review", "insufficient_transcript", "failed", "awaiting_category"]);
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
    try {
        const { id: conversationId } = await context.params;
        const userId = await requireUser();
        const conversation = await getConversation(userId, conversationId);
        if (!conversation) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Conversation not found" } }, { status: 404 });
        const runId = new URL(request.url).searchParams.get("runId");
        if (!runId) return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "runId is required" } }, { status: 400 });
        const db = await getMongoDb();
        const run = await db.collection("runs").findOne({ userId, conversationId, runId });
        if (!run) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Run not found" } }, { status: 404 });
        const lastEventHeader = request.headers.get("last-event-id");
        const fallbackCursor = new URL(request.url).searchParams.get("after");
        const rawCursor = lastEventHeader ?? fallbackCursor ?? "0";
        const cursor = /^\d+$/u.test(rawCursor) ? Number(rawCursor) : 0;
        let cancelled = false;

        const stream = new ReadableStream<Uint8Array>({
            async start(controller) {
                let eventId = cursor;
                let lastHeartbeat = Date.now();
                try {
                    while (!cancelled && !request.signal.aborted) {
                        const events = await listRunEventsAfter({ userId, conversationId, runId, eventId });
                        for (const item of events) {
                            if (cancelled || request.signal.aborted) break;
                            controller.enqueue(encoder.encode(`id: ${item.eventId}\nevent: ${item.type}\ndata: ${JSON.stringify(item.payload)}\n\n`));
                            eventId = item.eventId;
                        }
                        const currentRun = await db.collection("runs").findOne({ userId, conversationId, runId }, { projection: { status: 1 } });
                        if (currentRun && TERMINAL_RUN_STATUSES.has(String(currentRun.status))) break;
                        if (Date.now() - lastHeartbeat > 15_000) {
                            controller.enqueue(encoder.encode(": keep-alive\n\n"));
                            lastHeartbeat = Date.now();
                        }
                        await sleep(500);
                    }
                    controller.close();
                } catch {
                    if (!cancelled && !request.signal.aborted) controller.error(new Error("Run event stream failed"));
                }
            },
            cancel() { cancelled = true; },
        });
        return new Response(stream, {
            headers: {
                "content-type": "text/event-stream; charset=utf-8",
                "cache-control": "no-cache, no-transform",
                connection: "keep-alive",
                "x-accel-buffering": "no",
            },
        });
    } catch (error) {
        return jsonError(error);
    }
}
