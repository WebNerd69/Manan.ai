import { getMongoDb } from "@/setups/db/mongodb.setup";

export type WorkTask = {
    taskId: string;
    conversationId: string;
    runId: string;
    task: string;
    owner?: string;
    due?: string;
    completed: boolean;
    createdAt: Date;
    updatedAt?: Date;
};

export async function listTasks(userId: string, conversationId?: string) {
    const db = await getMongoDb();
    return db.collection<WorkTask>("tasks")
        .find({ userId, ...(conversationId ? { conversationId } : {}) })
        .sort({ createdAt: -1 })
        .limit(500)
        .toArray();
}

export async function patchTask(userId: string, input: {
    taskId: string;
    completed?: boolean;
    task?: string;
    owner?: string | null;
    due?: string | null;
}) {
    const $set: Record<string, unknown> = { updatedAt: new Date() };
    if (input.completed !== undefined) $set.completed = input.completed;
    if (input.task !== undefined) $set.task = input.task;
    if (input.owner !== undefined) $set.owner = input.owner ?? null;
    if (input.due !== undefined) $set.due = input.due ?? null;
    const db = await getMongoDb();
    return db.collection<WorkTask>("tasks").findOneAndUpdate(
        { userId, taskId: input.taskId },
        { $set },
        { returnDocument: "after" },
    );
}
