import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/setups/auth/clerk.setup";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { jsonError } from "@/services/http/response.service";

const CursorSchema = z.string().datetime().optional();

export async function GET(request: Request) {
    try {
        const userId = await requireUser();
        const db = await getMongoDb();
        const cursor = CursorSchema.parse(new URL(request.url).searchParams.get("cursor") ?? undefined);
        const filter = { userId, type: "session", ...(cursor ? { updatedAt: { $lt: new Date(cursor) } } : {}) };
        const docs = await db.collection("chats").find(filter).sort({ updatedAt: -1, sessionId: 1 }).limit(51).project({ _id: 0, sessionId: 1, title: 1, updatedAt: 1, lastMessagePreview: 1 }).toArray();
        const hasMore = docs.length > 50;
        const sessions = docs.slice(0, 50).map((doc) => ({ ...doc, sessionId: String(doc.sessionId), title: typeof doc.title === "string" ? doc.title : "New chat", updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt ?? new Date(0).toISOString()) }));
        const nextCursor = hasMore ? String(sessions[sessions.length - 1]?.updatedAt) : undefined;
        return NextResponse.json({ sessions, ...(nextCursor ? { nextCursor } : {}) });
    } catch (error) {
        return jsonError(error);
    }
}
