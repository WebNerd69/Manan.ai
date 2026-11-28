import { ObjectId } from "mongodb";
import { getMongoDb } from "@/app/setups/db/mongodb.setup";
import type { z } from "zod";
import type { TranscriptSegmentSchema } from "@/app/types/events";

type TranscriptSegment = z.infer<typeof TranscriptSegmentSchema>;

export type ConversationDocument = {
    _id: ObjectId;
    userId: string;
    category?: string;
    outputLanguage: string;
    userTimezone: string;
    recordedAt: Date;
    language?: string;
    detectedLanguages: string[];
    status: string;
    transcript: {
        text: string;
        segments: TranscriptSegment[];
        language?: string;
        version: number;
        edited: boolean;
    };
    createdAt: Date;
    updatedAt: Date;
};

export async function createConversation(
    userId: string,
    input: {
        text?: string;
        sessionId?: string;
        language?: string;
        segments?: TranscriptSegment[];
        outputLanguage?: string;
        userTimezone?: string;
    },
) {
    const db = await getMongoDb();
    const now = new Date();
    const document: Omit<ConversationDocument, "_id"> = {
        userId,
        outputLanguage: input.outputLanguage ?? "English",
        userTimezone: input.userTimezone ?? "Asia/Kolkata",
        recordedAt: now,
        ...(input.language ? { language: input.language } : {}),
        detectedLanguages: input.language ? [input.language] : [],
        status: "created",
        transcript: {
            text: input.text ?? "",
            segments: input.segments ?? [],
            ...(input.language ? { language: input.language } : {}),
            version: 1,
            edited: false,
        },
        createdAt: now,
        updatedAt: now,
    };
    if (input.sessionId) Object.assign(document, { sessionId: input.sessionId });
    const result = await db.collection("conversations").insertOne(document);
    return { ...document, _id: result.insertedId };
}

export async function listConversations(userId: string) {
    const db = await getMongoDb();
    return db
        .collection("conversations")
        .find({ userId })
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray();
}

export async function getConversation(userId: string, id: string) {
    if (!ObjectId.isValid(id)) return null;
    const db = await getMongoDb();
    return db.collection("conversations").findOne({ _id: new ObjectId(id), userId });
}

export async function updateTranscript(userId: string, id: string, text: string) {
    if (!ObjectId.isValid(id)) return null;
    const db = await getMongoDb();
    return db.collection("conversations").findOneAndUpdate(
        { _id: new ObjectId(id), userId },
        {
            $set: {
                "transcript.text": text,
                "transcript.edited": true,
                updatedAt: new Date(),
            },
            $inc: { "transcript.version": 1 },
        },
        { returnDocument: "after" },
    );
}
