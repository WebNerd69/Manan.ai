import { ObjectId } from "mongodb";
import { getMongoDb } from "@/app/setups/db/mongodb.setup";
import type { AgentOutput } from "@/app/graphs/state";

export async function saveAgentOutput(input: {
    userId: string;
    conversationId: string;
    runId: string;
    category?: string;
    output: AgentOutput;
    needsReview?: boolean;
}): Promise<string> {
    const db = await getMongoDb();
    const filter = {
        userId: input.userId,
        conversationId: input.conversationId,
        nodeId: input.output.nodeId,
        attempt: input.output.attempt,
    };
    const result = await db.collection("outputs").findOneAndUpdate(
        filter,
        {
            $set: {
                ...input.output,
                ...(input.category ? { category: input.category } : {}),
                runId: input.runId,
                needsReview: input.needsReview ?? false,
                updatedAt: new Date(),
            },
            $setOnInsert: { createdAt: new Date() },
        },
        { upsert: true, returnDocument: "after" },
    );
    const id = result?._id;
    if (!id) throw new Error("Failed to persist agent output");
    return id instanceof ObjectId ? id.toHexString() : String(id);
}

export async function getOutputsForConversation(userId: string, conversationId: string, runId?: string) {
    const db = await getMongoDb();
    return db
        .collection("outputs")
        .find({ userId, conversationId, ...(runId ? { runId } : {}) })
        .sort({ createdAt: 1 })
        .toArray();
}
