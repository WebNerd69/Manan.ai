import { Command } from "@langchain/langgraph";
import { ObjectId, type Db } from "mongodb";
import { ClassificationNeedsCategorySchema, ClassificationResultSchema, GraphNodeStatusSchema, ResearchProgressSchema, RunCompletedSchema } from "@/types/events";
import { createMainGraph } from "@/graphs/main.graph";
import { nodeNames } from "@/graphs/nodeNames";
import { getConversation } from "@/repositories/conversations.repository";
import { getLangGraphCheckpointer } from "@/setups/graph/langgraphCheckpointer.setup";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { appendRunEvent } from "./runEvents.service";
import { reindexConversation } from "@/services/appContext/appContext.service";
import { logger } from "@/types/lib/logger";

export type ExecuteRunInput = {
    userId: string;
    conversationId: string;
    runId: string;
    category?: "classroom" | "workMeeting" | "brainstorming" | "dayToDay";
    outputLanguage?: string;
    resume: boolean;
};

const categories = ["classroom", "workMeeting", "brainstorming", "dayToDay"] as const;

export async function executeRun(input: ExecuteRunInput): Promise<void> {
    const { userId, conversationId, runId } = input;
    let db: Db | undefined;
    let activeNode: { node: string; attempt: number } | undefined;
    try {
        db = await getMongoDb();
        const conversation = await getConversation(userId, conversationId);
        if (!conversation) throw new Error("Conversation not found");
        const graph = await createMainGraph({ checkpointer: await getLangGraphCheckpointer() });
        const config = { configurable: { thread_id: `${conversationId}:${runId}` } };
        const graphInput = input.resume
            ? new Command({ resume: input.category })
            : {
                  userId,
                  conversationId,
                  runId,
                  outputLanguage: input.outputLanguage ?? conversation.outputLanguage,
                  userTimezone: conversation.userTimezone,
                  recordedAt: conversation.recordedAt.toISOString(),
                  transcript: conversation.transcript,
                  ...(input.category ? { categoryOverride: input.category } : {}),
                  status: "running" as const,
              };

        const nodeAttempts = new Map<string, number>();
        const graphEvents = await graph.stream(graphInput, { ...config, streamMode: ["debug", "custom"] });
        for await (const [mode, data] of graphEvents) {
            if (mode === "custom") {
                const custom = data as { type?: unknown; node?: unknown };
                if (custom.type === "research:progress") {
                    const payload = ResearchProgressSchema.parse(custom);
                    if (nodeNames.includes(payload.node as (typeof nodeNames)[number])) await appendRunEvent({ userId, conversationId, runId, type: "research:progress", payload });
                }
                continue;
            }
            if (mode !== "debug" || !data || typeof data !== "object") continue;
            const debug = data as { type?: unknown; payload?: { name?: unknown; error?: unknown } };
            const node = debug.payload?.name;
            if (typeof node !== "string" || !nodeNames.includes(node as (typeof nodeNames)[number])) continue;
            const priorAttempt = nodeAttempts.get(node) ?? 0;
            if (debug.type === "task") {
                const attempt = priorAttempt + 1;
                nodeAttempts.set(node, attempt);
                activeNode = { node, attempt };
                const payload = GraphNodeStatusSchema.parse({ node, status: attempt > 1 ? "retrying" : "started", attempt });
                await appendRunEvent({ userId, conversationId, runId, type: "graph:node-status", payload });
            } else if (debug.type === "task_result") {
                const failed = Boolean(debug.payload?.error);
                const payload = GraphNodeStatusSchema.parse({ node, status: failed ? "failed" : "completed", attempt: Math.max(1, priorAttempt) });
                await appendRunEvent({ userId, conversationId, runId, type: "graph:node-status", payload });
                if (activeNode?.node === node) activeNode = undefined;
            }
        }

        const snapshot = await graph.getState(config);
        const finalState = snapshot.values;
        if (!finalState.category && snapshot.next.includes("classifierNode")) {
            const status = "awaiting_category";
            const payload = ClassificationNeedsCategorySchema.parse({
                candidates: [...categories],
                confidence: finalState.categoryConfidence,
                message: { text: "Which category fits this conversation?", tone: "warning" },
            });
            await appendRunEvent({ userId, conversationId, runId, type: "classification:needs_category", payload });
            await db.collection("runs").updateOne(
                { userId, conversationId, runId },
                { $set: { status, updatedAt: new Date() } },
            );
            await db.collection("conversations").updateOne(
                { _id: new ObjectId(conversationId), userId, activeRunId: runId },
                { $set: { status, updatedAt: new Date() } },
            );
            return;
        }

        if (finalState.category) {
            const payload = ClassificationResultSchema.parse({
                category: finalState.category,
                confidence: finalState.categoryConfidence,
                message: { text: `Looks like ${finalState.category} (${Math.round(finalState.categoryConfidence * 100)}%)`, tone: "info" },
            });
            await appendRunEvent({ userId, conversationId, runId, type: "classification:result", payload });
        }
        const payload = RunCompletedSchema.parse({ runId, status: finalState.status, outputs: Object.keys(finalState.agentOutputs) });
        await appendRunEvent({ userId, conversationId, runId, type: "run:completed", payload });
        await db.collection("runs").updateOne(
            { userId, conversationId, runId },
            { $set: { status: finalState.status, category: finalState.category, updatedAt: new Date(), completedAt: new Date() } },
        );
        await db.collection("conversations").updateOne(
            { _id: new ObjectId(conversationId), userId, activeRunId: runId },
            { $set: { status: finalState.status, category: finalState.category, ...(finalState.subCategory ? { subCategory: finalState.subCategory } : {}), latestRunId: runId, updatedAt: new Date() }, $unset: { activeRunId: "" } },
        );
        try { await reindexConversation(userId, conversationId); }
        catch (error) { logger.warn("Conversation completed but App Context re-index failed", { conversationId, message: error instanceof Error ? error.message : String(error) }); }
    } catch (error) {
        if (!db) return;
        const message = error instanceof Error ? error.message : "Run failed";
        if (activeNode) {
            const failedNode = GraphNodeStatusSchema.parse({ ...activeNode, status: "failed" });
            await appendRunEvent({ userId, conversationId, runId, type: "graph:node-status", payload: failedNode });
        }
        await appendRunEvent({
            userId,
            conversationId,
            runId,
            type: "error",
            payload: { error: { code: "RUN_FAILED", message: "Run failed. Retry from this conversation." } },
        });
        await db.collection("runs").updateOne(
            { userId, conversationId, runId },
            { $set: { status: "failed", error: message, updatedAt: new Date(), completedAt: new Date() } },
        );
        await db.collection("conversations").updateOne(
            { _id: new ObjectId(conversationId), userId, activeRunId: runId },
            { $set: { status: "failed", latestRunId: runId, updatedAt: new Date() }, $unset: { activeRunId: "" } },
        );
    }
}
