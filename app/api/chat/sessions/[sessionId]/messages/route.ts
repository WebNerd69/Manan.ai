import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/setups/auth/clerk.setup";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { jsonError } from "@/services/http/response.service";

const SessionIdSchema = z.string().trim().min(1).max(128);

export async function GET(_request: Request, context: { params: Promise<{ sessionId: string }> }) {
    try {
        const { sessionId: rawId } = await context.params;
        const sessionId = SessionIdSchema.parse(rawId);
        const userId = await requireUser();
        const db = await getMongoDb();
        const messages = await db.collection("chats")
            .find({ userId, sessionId })
            .sort({ createdAt: -1 })
            .limit(200)
            .toArray();
        return NextResponse.json({ messages: messages.reverse() });
    } catch (error) {
        return jsonError(error);
    }
}
