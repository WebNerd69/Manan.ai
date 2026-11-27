import { getMongoDb } from "@/setups/db/mongodb.setup";

export type PersistedRunEvent = {
    userId: string;
    conversationId: string;
    runId: string;
    eventId: number;
    type: string;
    payload: unknown;
    createdAt: Date;
};

/** Persist one compact, replayable client-facing event in the run's sequence. */
export async function appendRunEvent(input: Omit<PersistedRunEvent, "eventId" | "createdAt">) {
    const db = await getMongoDb();
    const runs = db.collection("runs");
    const run = await runs.findOneAndUpdate(
        { userId: input.userId, conversationId: input.conversationId, runId: input.runId },
        { $inc: { lastEventId: 1 }, $set: { updatedAt: new Date() } },
        { returnDocument: "after" },
    );
    if (!run) throw new Error("Cannot append an event to a missing run");
    const event: PersistedRunEvent = {
        ...input,
        eventId: typeof run.lastEventId === "number" ? run.lastEventId : 1,
        createdAt: new Date(),
    };
    await db.collection("runEvents").insertOne(event);
    return event;
}

export async function listRunEventsAfter(input: {
    userId: string;
    conversationId: string;
    runId: string;
    eventId: number;
}) {
    const db = await getMongoDb();
    return db
        .collection<PersistedRunEvent>("runEvents")
        .find({
            userId: input.userId,
            conversationId: input.conversationId,
            runId: input.runId,
            eventId: { $gt: input.eventId },
        })
        .sort({ eventId: 1 })
        .limit(250)
        .toArray();
}
