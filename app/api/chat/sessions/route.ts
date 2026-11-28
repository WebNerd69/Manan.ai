import { NextResponse } from "next/server";
import { requireUser } from "@/setups/auth/clerk.setup";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { jsonError } from "@/services/http/response.service";

export async function GET() {
    try {
        const userId = await requireUser();
        const db = await getMongoDb();
        const sessions = await db.collection("chats").aggregate([
            { $match: { userId } },
            { $sort: { createdAt: -1 } },
            { $group: { _id: "$sessionId", latestAt: { $first: "$createdAt" }, lastMessage: { $first: "$content" }, conversationId: { $first: "$conversationId" }, messageCount: { $sum: 1 } } },
            { $sort: { latestAt: -1 } },
            { $limit: 50 },
            { $project: { _id: 0, sessionId: "$_id", latestAt: 1, lastMessage: 1, conversationId: 1, messageCount: 1 } },
        ]).toArray();
        return NextResponse.json({ sessions });
    } catch (error) {
        return jsonError(error);
    }
}
