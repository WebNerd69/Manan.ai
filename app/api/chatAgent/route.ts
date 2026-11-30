import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/setups/auth/clerk.setup";
import { createHash, randomUUID } from "node:crypto";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import {
    readSessionMemory,
    appendSessionMemory,
} from "@/setups/memory/redisIrisAgentMemory.setup";
import { jsonError } from "@/app/services/http/response.service";
import { streamConversationAnswer } from "@/agents/conversationAgent/conversationAgent.agent";
import { getConversation } from "@/repositories/conversations.repository";
import { NotFoundError } from "@/types/lib/errors";
import { logger } from "@/types/lib/logger";
import { claimFirstChatTitle, generateChatTitle, lockFirstChatTitle } from "@/services/chat/title.service";
import { ensureChatSession } from "@/services/chat/chat.service";

const ChatRequestSchema = z.object({
    message: z.string().min(1).max(10_000),
    sessionId: z.uuidv4(),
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
        let memory: unknown[] = [];
        try {
            memory = await readSessionMemory(memorySessionId);
        } catch (error) {
            logger.warn("Chat memory read failed; continuing without session memory", {
                message: error instanceof Error ? error.message : String(error),
            });
        }
        const mongo = await getMongoDb();
        await ensureChatSession(userId, input.sessionId);
        const history = await mongo
            .collection("chats")
            .find({ userId, sessionId: input.sessionId, type: { $ne: "session" } })
            .sort({ createdAt: -1 })
            .limit(12)
            .toArray();
        const promptContext: Array<{ id: string; title: string; conversationId: string; markdown: string }> = [];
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
                    const userMessageId = randomUUID();
                    let sources: Array<{ conversationId: string; outputId: string; sourceNode?: string; title: string; section?: string; externalUrls: string[] }> = [];
                    for await (const event of streamConversationAnswer({
                        message: input.message,
                        context: promptContext,
                        memory: prior,
                        userId,
                        sessionId: input.sessionId,
                        userMessageId,
                    })) {
                        if (event.type === "sources") {
                            sources = event.sources;
                            controller.enqueue(sse("chat:sources", { sources }));
                        } else if (event.type === "amendment") {
                            controller.enqueue(sse("chat:amendment", event.amendment));
                        } else {
                            answer += event.token;
                            controller.enqueue(sse("chat:token", { token: event.token }));
                        }
                    }
                    await mongo.collection("chats").insertMany([
                        {
                            userId,
                            sessionId: input.sessionId,
                            conversationId: input.conversationId,
                            role: "user",
                            content: input.message,
                            messageId: userMessageId,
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
                    await mongo.collection("chats").updateOne({ userId, sessionId: input.sessionId, type: "session" }, { $set: { updatedAt: new Date(), lastMessagePreview: input.message.slice(0, 180) } });
                    if (await claimFirstChatTitle(userId, input.sessionId)) {
                        const titleHistory = await mongo.collection("chats").find({ userId, sessionId: input.sessionId, type: { $ne: "session" } }).sort({ createdAt: 1, _id: 1 }).limit(24).toArray();
                        const firstUserMessage = titleHistory.find((row) => row.role === "user");
                        const firstAssistantMessage = titleHistory.find((row) => row.role === "assistant");
                        const title = await generateChatTitle(String(firstUserMessage?.content ?? input.message), String(firstAssistantMessage?.content ?? answer));
                        if (await lockFirstChatTitle(userId, input.sessionId, title)) controller.enqueue(sse("chat:title", { title }));
                        await mongo.collection("chats").updateOne({ userId, sessionId: input.sessionId, type: "session" }, { $set: { lastMessagePreview: input.message.slice(0, 180) } });
                    } else {
                        await mongo.collection("chats").updateOne({ userId, sessionId: input.sessionId, type: "session" }, { $set: { updatedAt: new Date(), lastMessagePreview: input.message.slice(0, 180) } });
                    }
                    try {
                        await appendSessionMemory(memorySessionId, userId, "USER", input.message);
                        await appendSessionMemory(memorySessionId, userId, "ASSISTANT", answer);
                    } catch (error) {
                        logger.warn("Chat memory write failed; chat remains saved in MongoDB", {
                            message: error instanceof Error ? error.message : String(error),
                        });
                    }
                    controller.enqueue(sse("chat:done", { sessionId: input.sessionId }));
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
