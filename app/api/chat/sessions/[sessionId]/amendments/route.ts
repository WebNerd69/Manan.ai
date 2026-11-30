import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/setups/auth/clerk.setup";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { listChatAmendments } from "@/services/chat/amendments.service";
import { jsonError } from "@/services/http/response.service";

const SessionSchema = z.string().uuid();
export async function GET(_request: Request, context: { params: Promise<{ sessionId: string }> }) {
    try {
        const { sessionId } = await context.params;
        SessionSchema.parse(sessionId);
        const userId = await requireUser();
        const db = await getMongoDb();
        if (await db.collection("chats").findOne({ sessionId, userId: { $ne: userId } }, { projection: { _id: 1 } })) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Chat session not found" } }, { status: 404 });
        return NextResponse.json({ amendments: await listChatAmendments(userId, sessionId) });
    } catch (error) { return jsonError(error); }
}
