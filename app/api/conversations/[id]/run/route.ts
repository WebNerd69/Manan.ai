import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/setups/auth/clerk.setup";
import { getConversation } from "@/repositories/conversations.repository";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { jsonError } from "@/services/http/response.service";
import { executeRun } from "@/services/runs/runExecution.service";
import { categories } from "@/graphs/nodeNames";

const RunRequestSchema = z.object({
    category: z.enum(categories).optional(),
    runId: z.string().min(1).optional(),
    outputLanguage: z.string().min(1).max(80).optional(),
}).strict();

function conflict(runId?: string) {
    return NextResponse.json(
        { error: { code: "RUN_ALREADY_ACTIVE", message: "A run is already active for this conversation." }, runId },
        { status: 409 },
    );
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
    try {
        const { id: conversationId } = await context.params;
        const userId = await requireUser();
        const input = RunRequestSchema.parse(await request.json());
        if (input.runId && !input.category) {
            return NextResponse.json(
                { error: { code: "CATEGORY_REQUIRED", message: "Choose a category to resume this run." } },
                { status: 400 },
            );
        }
        const conversation = await getConversation(userId, conversationId);
        if (!conversation) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Conversation not found" } }, { status: 404 });

        const db = await getMongoDb();
        const runs = db.collection("runs");
        let runId: string;
        let resume = false;

        if (input.runId && input.category) {
            const run = await runs.findOne({ userId, conversationId, runId: input.runId, status: "awaiting_category" });
            if (!run) return conflict(typeof conversation.activeRunId === "string" ? conversation.activeRunId : undefined);
            const claimed = await runs.updateOne(
                { _id: run._id, userId, status: "awaiting_category" },
                { $set: { status: "running", updatedAt: new Date() } },
            );
            if (claimed.modifiedCount !== 1) return conflict(input.runId);
            const conversationLock = await db.collection("conversations").updateOne(
                { _id: conversation._id, userId, activeRunId: input.runId },
                { $set: { status: "running", updatedAt: new Date() } },
            );
            if (conversationLock.modifiedCount !== 1) {
                await runs.updateOne(
                    { _id: run._id, userId, status: "running" },
                    { $set: { status: "awaiting_category", updatedAt: new Date() } },
                );
                return conflict(typeof conversation.activeRunId === "string" ? conversation.activeRunId : undefined);
            }
            runId = input.runId;
            resume = true;
        } else {
            runId = randomUUID();
            const claimed = await db.collection("conversations").updateOne(
                {
                    _id: conversation._id,
                    userId,
                    status: { $nin: ["running", "awaiting_category"] },
                    $or: [{ activeRunId: { $exists: false } }, { activeRunId: null }],
                },
                { $set: { activeRunId: runId, status: "running", updatedAt: new Date() } },
            );
            if (claimed.modifiedCount !== 1) {
                const current = await getConversation(userId, conversationId);
                return conflict(typeof current?.activeRunId === "string" ? current.activeRunId : undefined);
            }
            try {
                await runs.insertOne({
                    userId,
                    conversationId,
                    runId,
                    status: "running",
                    lastEventId: 0,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                });
            } catch (error) {
                await db.collection("conversations").updateOne(
                    { _id: conversation._id, userId, activeRunId: runId },
                    { $set: { status: conversation.status, updatedAt: new Date() }, $unset: { activeRunId: "" } },
                );
                throw error;
            }
        }

        // The custom Node server owns this process beyond the HTTP response lifetime.
        // The stream endpoint below only reads persisted events and never runs the graph.
        void executeRun({
            userId,
            conversationId,
            runId,
            ...(input.category ? { category: input.category } : {}),
            ...(input.outputLanguage ? { outputLanguage: input.outputLanguage } : {}),
            resume,
        });
        return NextResponse.json({ runId, status: "running" }, { status: 202 });
    } catch (error) {
        return jsonError(error);
    }
}
