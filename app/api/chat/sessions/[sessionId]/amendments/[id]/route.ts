import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/setups/auth/clerk.setup";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { revokeChatInstruction } from "@/services/chat/amendments.service";
import { jsonError } from "@/services/http/response.service";

export async function DELETE(_request: Request, context: { params: Promise<{ sessionId: string; id: string }> }) {
    try {
        const { sessionId, id } = await context.params;
        z.string().uuid().parse(sessionId);
        z.string().uuid().parse(id);
        const userId = await requireUser();
        const db = await getMongoDb();
        if (await db.collection("chats").findOne({ sessionId, userId: { $ne: userId } }, { projection: { _id: 1 } })) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Chat session not found" } }, { status: 404 });
        return NextResponse.json(await revokeChatInstruction(userId, sessionId, id));
    } catch (error) { return jsonError(error); }
}
