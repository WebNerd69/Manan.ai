import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/setups/auth/clerk.setup";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { jsonError } from "@/services/http/response.service";

const SessionIdSchema = z.string().trim().min(1).max(128);

export async function GET(
  _request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const { sessionId: rawId } = await context.params;
    const sessionId = SessionIdSchema.parse(rawId);
    const userId = await requireUser();
    const db = await getMongoDb();
    const owner = await db.collection("chats").findOne({ sessionId, userId: { $ne: userId } }, { projection: { _id: 1 } });
    if (owner) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Chat session not found" } }, { status: 404 });
    const messages = await db
      .collection("chats")
      .find({ userId, sessionId, type: { $ne: "session" } })
      .sort({ createdAt: 1, _id: 1 })
      .limit(200)
      .toArray();

    return NextResponse.json({ messages });
  } catch (error) {
    return jsonError(error);
  }
}
