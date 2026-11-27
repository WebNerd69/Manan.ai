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
    await db.collection("userSettings").createIndex({ userId: 1 }, { unique: true });
}
