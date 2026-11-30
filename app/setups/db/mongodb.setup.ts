import { MongoClient, type Db } from "mongodb";
import { getEnv } from "@/app/config/env.config";

type MongoCache = { client?: MongoClient; db?: Db };
declare global {
    var __mananMongo: MongoCache | undefined;
}

export async function getMongoDb(): Promise<Db> {
    globalThis.__mananMongo ??= {};
    if (!globalThis.__mananMongo.db) {
        const env = getEnv();
        const client = new MongoClient(env.MONGODB_URI);
        await client.connect();
        const db = client.db(env.MONGODB_DATABASE);
        globalThis.__mananMongo.client = client;
        globalThis.__mananMongo.db = db;
        await ensureMongoIndexes(db);
    }
    return globalThis.__mananMongo.db;
}

export async function getMongoClient(): Promise<MongoClient> {
    await getMongoDb();
    const client = globalThis.__mananMongo?.client;
    if (!client) throw new Error("MongoDB client did not initialize");
    return client;
}

export async function closeMongoClient(): Promise<void> {
    const client = globalThis.__mananMongo?.client;
    globalThis.__mananMongo = {};
    await client?.close();
}

async function ensureMongoIndexes(db: Db): Promise<void> {
    const userCollections = [
        "conversations",
        "transcripts",
        "runs",
        "runEvents",
        "transcriptionJobs",
        "userSettings",
        "outputs",
        "tasks",
        "listItems",
        "reminders",
        "chats",
        "calendarCredentials",
    ];
    for (const collection of userCollections) {
        await db.collection(collection).createIndex({ userId: 1, createdAt: -1 });
        await db.collection(collection).createIndex({ userId: 1, conversationId: 1 });
    }
    await db
        .collection("reminders")
        .createIndex({ userId: 1, idempotencyKey: 1 }, { unique: true, sparse: true });
    await db.collection("runEvents").createIndex(
        { userId: 1, conversationId: 1, runId: 1, eventId: 1 },
        { unique: true },
    );
    await db.collection("transcriptionJobs").createIndex({ userId: 1, jobId: 1 }, { unique: true });
    await db.collection("tasks").createIndex({ userId: 1, taskId: 1 }, { unique: true, sparse: true });
    await db.collection("listItems").createIndex({ userId: 1, conversationId: 1, itemKey: 1 }, { unique: true });
    await db.collection("listItems").createIndex({ userId: 1, outputId: 1 });
    await db.collection("userSettings").createIndex({ userId: 1 }, { unique: true });
}
