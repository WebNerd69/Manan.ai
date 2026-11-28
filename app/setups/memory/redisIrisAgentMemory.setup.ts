import { z } from "zod";
import { randomUUID } from "node:crypto";
import { getEnv } from "@/app/config/env.config";

const MemoryEventSchema = z.object({
    eventId: z.string().optional(),
    role: z.string(),
    actorId: z.string().optional(),
    content: z.array(z.object({ text: z.string().optional() })).default([]),
    createdAt: z.string().optional(),
});
const MemoryResponseSchema = z.object({ events: z.array(MemoryEventSchema).default([]) });
function config(): { url: string; token: string } {
    const env = getEnv();
    if (
        !env.REDIS_IRIS_AGENT_MEMORY_URL ||
        !env.REDIS_IRIS_AGENT_MEMORY_TOKEN ||
        !env.REDIS_IRIS_AGENT_MEMORY_STORE_ID
    )
        throw new Error("Redis Iris Agent Memory credentials are not configured");
    return {
        url: `${env.REDIS_IRIS_AGENT_MEMORY_URL.replace(/\/$/, "")}/iris/data/v1/agent-memory/stores/${encodeURIComponent(env.REDIS_IRIS_AGENT_MEMORY_STORE_ID)}`,
        token: env.REDIS_IRIS_AGENT_MEMORY_TOKEN,
    };
}

export async function readSessionMemory(sessionId: string): Promise<unknown[]> {
    const target = config();
    const response = await fetch(
        `${target.url}/sessions/${encodeURIComponent(sessionId)}`,
        { headers: { authorization: `Bearer ${target.token}` } },
    );
    // A newly-created local chat has no corresponding Redis session yet.
    // That is an expected empty-memory state, not an integration failure.
    if (response.status === 404) return [];
    if (!response.ok)
        throw new Error(
            `Redis Iris Agent Memory read failed (${response.status}); verify vendor API contract`,
        );
    return MemoryResponseSchema.parse(await response.json()).events.map((event) => ({
        role: event.role,
        actorId: event.actorId,
        content: event.content.map((item) => item.text ?? "").join(""),
        createdAt: event.createdAt,
    }));
}

export async function appendSessionMemory(
    sessionId: string,
    actorId: string,
    role: "USER" | "ASSISTANT",
    content: string,
): Promise<void> {
    const target = config();
    const response = await fetch(
        `${target.url}/sessions/${encodeURIComponent(sessionId)}/events`,
        {
            method: "POST",
            headers: {
                authorization: `Bearer ${target.token}`,
                "content-type": "application/json",
            },
            body: JSON.stringify({
                actorId,
                role,
                content: [{ text: content }],
                createdAt: new Date().toISOString(),
                idempotencyKey: randomUUID(),
            }),
        },
    );
    if (!response.ok)
        throw new Error(
            `Redis Iris Agent Memory write failed (${response.status}); verify vendor API contract`,
        );
}
