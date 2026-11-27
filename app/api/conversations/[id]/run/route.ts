import { randomUUID } from "node:crypto";
import { Command } from "@langchain/langgraph";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/setups/auth/clerk.setup";
import { getLangGraphCheckpointer } from "@/setups/graph/langgraphCheckpointer.setup";
import { createMainGraph } from "@/graphs/main.graph";
import { categories, nodeNames } from "@/graphs/nodeNames";
import { getConversation } from "@/repositories/conversations.repository";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { NotFoundError } from "@/types/lib/errors";
import { jsonError } from "@/app/services/http/response.service";
import {
    GraphNodeStatusSchema,
    ClassificationNeedsCategorySchema,
    ClassificationResultSchema,
    RunCompletedSchema,
} from "@/types/events";

const RunRequestSchema = z.object({
    category: z.enum(categories).optional(),
    runId: z.string().optional(),
    outputLanguage: z.string().optional(),
});
const encoder = new TextEncoder();
function event(name: string, data: unknown): Uint8Array {
    return encoder.encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function POST(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await context.params;
        const userId = await requireUser();
        const input = RunRequestSchema.parse(await request.json());
        const conversation = await getConversation(userId, id);
        if (!conversation) throw new NotFoundError("Conversation not found");
        const runId = input.runId ?? randomUUID();
        const db = await getMongoDb();
        await db
            .collection("runs")
            .updateOne(
                { userId, conversationId: id, runId },
                {
                    $setOnInsert: {
                        userId,
                        conversationId: id,
                        runId,
                        status: "running",
                        createdAt: new Date(),
                    },
                    $set: { updatedAt: new Date() },
                },
                { upsert: true },
            );
        const graph = await createMainGraph({
            checkpointer: await getLangGraphCheckpointer(),
        });
        const config = { configurable: { thread_id: `${id}:${runId}` } };
        const resume = Boolean(input.runId && input.category);
        const graphInput = resume
            ? new Command({ resume: input.category })
            : {
                  userId,
                  conversationId: id,
                  runId,
                  outputLanguage: input.outputLanguage ?? conversation.outputLanguage,
                  userTimezone: conversation.userTimezone,
                  recordedAt: conversation.recordedAt.toISOString(),
                  transcript: conversation.transcript,
                  ...(input.category ? { categoryOverride: input.category } : {}),
                  status: "running" as const,
              };

        const stream = new ReadableStream<Uint8Array>({
            async start(controller) {
                try {
                    const nodeAttempts = new Map<string, number>();
                    const events = graph.streamEvents(graphInput, {
                        ...config,
                        version: "v2",
                    });
                    for await (const rawEvent of events) {
                        const metadata = rawEvent.metadata;
                        const node =
                            typeof metadata?.langgraph_node === "string"
                                ? metadata.langgraph_node
                                : undefined;
                        if (
                            !node ||
                            !nodeNames.includes(node as (typeof nodeNames)[number])
                        )
                            continue;
                        const priorAttempt = nodeAttempts.get(node) ?? 0;
                        if (rawEvent.event === "on_chain_start") {
                            const attempt = priorAttempt + 1;
                            nodeAttempts.set(node, attempt);
                            const status = attempt > 1 ? "retrying" : "started";
                            controller.enqueue(
                                event(
                                    "graph:node-status",
                                    GraphNodeStatusSchema.parse({
                                        node,
                                        status,
                                        attempt,
                                    }),
                                ),
                            );
                        } else if (rawEvent.event === "on_chain_end") {
                            controller.enqueue(
                                event(
                                    "graph:node-status",
                                    GraphNodeStatusSchema.parse({
                                        node,
                                        status: "completed",
                                        attempt: Math.max(1, priorAttempt),
                                    }),
                                ),
                            );
                        }
                    }
                    const snapshot = await graph.getState(config);
                    const finalState = snapshot.values;
                    if (
                        !finalState.category &&
                        snapshot.next.includes("classifierNode")
                    ) {
                        const status = "awaiting_category";
                        await db
                            .collection("runs")
                            .updateOne(
                                { userId, conversationId: id, runId },
                                { $set: { status, updatedAt: new Date() } },
                            );
                        await db
                            .collection("conversations")
                            .updateOne(
                                { _id: conversation._id, userId },
                                { $set: { status, updatedAt: new Date() } },
                            );
                        controller.enqueue(
                            event(
                                "classification:needs_category",
                                ClassificationNeedsCategorySchema.parse({
                                    candidates: [
                                        "classroom",
                                        "workMeeting",
                                        "brainstorming",
                                        "dayToDay",
                                    ],
                                    confidence: finalState.categoryConfidence,
                                    message: {
                                        text: "Which category fits this conversation?",
                                        tone: "warning",
                                    },
                                }),
                            ),
                        );
                    } else {
                        if (finalState.category)
                            controller.enqueue(
                                event(
                                    "classification:result",
                                    ClassificationResultSchema.parse({
                                        category: finalState.category,
                                        confidence: finalState.categoryConfidence,
                                        message: {
                                            text: `Looks like ${finalState.category} (${Math.round(finalState.categoryConfidence * 100)}%)`,
                                            tone: "info",
                                        },
                                    }),
                                ),
                            );
                        await db
                            .collection("runs")
                            .updateOne(
                                { userId, conversationId: id, runId },
                                {
                                    $set: {
                                        status: finalState.status,
                                        category: finalState.category,
                                        updatedAt: new Date(),
                                        completedAt: new Date(),
                                    },
                                },
                            );
                        await db
                            .collection("conversations")
                            .updateOne(
                                { _id: conversation._id, userId },
                                {
                                    $set: {
                                        status: finalState.status,
                                        category: finalState.category,
                                        updatedAt: new Date(),
                                    },
                                },
                            );
                        controller.enqueue(
                            event(
                                "run:completed",
                                RunCompletedSchema.parse({
                                    runId,
                                    status: finalState.status,
                                    outputs: Object.keys(finalState.agentOutputs),
                                }),
                            ),
                        );
                    }
                    controller.close();
                } catch (error) {
                    const message = error instanceof Error ? error.message : "Run failed";
                    await db
                        .collection("runs")
                        .updateOne(
                            { userId, conversationId: id, runId },
                            {
                                $set: {
                                    status: "failed",
                                    error: message,
                                    updatedAt: new Date(),
                                },
                            },
                        );
                    controller.enqueue(
                        event("error", { error: { code: "RUN_FAILED", message } }),
                    );
                    controller.close();
                }
            },
        });
        return new Response(stream, {
            headers: {
                "content-type": "text/event-stream; charset=utf-8",
                "cache-control": "no-cache, no-transform",
                connection: "keep-alive",
                "x-run-id": runId,
            },
        });
    } catch (error) {
        return jsonError(error);
    }
}
