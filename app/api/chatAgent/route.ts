import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/setups/auth/clerk.setup";
import { createHash } from "node:crypto";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import {
    readSessionMemory,
    appendSessionMemory,
} from "@/setups/memory/redisIrisAgentMemory.setup";
import {
    searchAppContext,
    addToAppContext,
} from "@/app/services/appContext/appContext.service";
import { jsonError } from "@/app/services/http/response.service";
import { ObjectId } from "mongodb";
import { streamConversationAnswer } from "@/agents/conversationAgent/conversationAgent.agent";
import { getConversation } from "@/repositories/conversations.repository";
import { NotFoundError } from "@/types/lib/errors";
import { logger } from "@/types/lib/logger";

const ChatRequestSchema = z.object({
    message: z.string().min(1).max(10_000),
    sessionId: z.string().trim().min(1).max(128),
    conversationId: z.string().optional(),
}).strict();
const encoder = new TextEncoder();
function sse(name: string, value: unknown): Uint8Array {
    return encoder.encode(`event: ${name}\ndata: ${JSON.stringify(value)}\n\n`);
}

export async function POST(request: Request) {
    try {
        const userId = await requireUser();
        const input = ChatRequestSchema.parse(await request.json());
        if (input.conversationId && !(await getConversation(userId, input.conversationId))) throw new NotFoundError("Conversation not found");
        // Redis Agent Memory rejects ':' in session IDs. Hashing also keeps the
        // provider identifier stable without coupling it to Clerk's ID format.
        const memorySessionId = createHash("sha256")
            .update(`${userId}\u0000${input.sessionId}`)
            .digest("hex");
        const contexts = await searchAppContext(userId, input.message, 6);
        let memory: unknown[] = [];
        try {
            memory = await readSessionMemory(memorySessionId);
        } catch (error) {
            logger.warn("Chat memory read failed; continuing without session memory", {
                message: error instanceof Error ? error.message : String(error),
            });
        }
        const mongo = await getMongoDb();
        const history = await mongo
            .collection("chats")
            .find({ userId, sessionId: input.sessionId })
            .sort({ createdAt: -1 })
            .limit(12)
            .toArray();
        const promptContext = contexts.map((entry) => ({
            id: entry.id,
            title: entry.title,
            conversationId: entry.conversationId,
            markdown: entry.markdown,
        }));
        const prior = [
            ...history
                .reverse()
                .map((entry) => ({ role: entry.role, content: entry.content })),
            ...memory.slice(-6),
        ];
        const stream = new ReadableStream<Uint8Array>({
            async start(controller) {
                try {
                    let answer = "";
                    for await (const token of streamConversationAnswer({
                        message: input.message,
                        context: promptContext,
                        memory: prior,
                    })) {
                        answer += token;
                        controller.enqueue(sse("chat:token", { token }));
                    }
                    const sources = contexts.filter((entry) => ObjectId.isValid(entry.conversationId)).map((entry) => ({
                        conversationId: String(entry.conversationId),
                        outputId: String(entry.id),
                        sourceNode: entry.sourceNode,
                        title: String(entry.title),
                    }));
                    controller.enqueue(sse("chat:sources", { sources }));
                    await mongo.collection("chats").insertMany([
                        {
                            userId,
                            sessionId: input.sessionId,
                            conversationId: input.conversationId,
                            role: "user",
                            content: input.message,
                            createdAt: new Date(),
                        },
                        {
                            userId,
                            sessionId: input.sessionId,
                            conversationId: input.conversationId,
                            role: "assistant",
                            content: answer,
                            sources,
                            createdAt: new Date(),
                        },
                    ]);
                    try {
                        await appendSessionMemory(memorySessionId, userId, "USER", input.message);
                        await appendSessionMemory(memorySessionId, userId, "ASSISTANT", answer);
                    } catch (error) {
                        logger.warn("Chat memory write failed; chat remains saved in MongoDB", {
                            message: error instanceof Error ? error.message : String(error),
                        });
                    }
                    if (
                        /\b(save|add)\b.{0,30}\b(note|context|app context)\b/i.test(
                            input.message,
                        )
                    ) {
                        const conversationId =
                            input.conversationId && ObjectId.isValid(input.conversationId)
                                ? input.conversationId
                                : `chat:${input.sessionId}`;
                        await addToAppContext({
                            userId,
                            conversationId,
                            category: "dayToDay",
                            sourceNode: "conversationAgent",
                            kind: "chat_saved_note",
                            title: "Saved conversation note",
                            markdown: `# Saved note\n\n${answer}`,
                            contextSummary: answer.slice(0, 500),
                            language: "English",
                            createdAt: new Date().toISOString(),
                        });
                    }
                    controller.close();
                } catch (error) {
                    controller.enqueue(
                        sse("error", {
                            error: {
                                code: "CHAT_FAILED",
                                message:
                                    error instanceof Error
                                        ? error.message
                                        : "Chat failed",
                            },
                        }),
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
            },
        });
    } catch (error) {
        logger.error("Chat request could not start", {
            message: error instanceof Error ? error.message : String(error),
        });
        return jsonError(error);
    }
}
