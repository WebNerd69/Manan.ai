import { getMongoDb } from "@/setups/db/mongodb.setup";
import { NotFoundError } from "@/types/lib/errors";

export async function ensureChatSession(userId: string, sessionId: string): Promise<void> {
    const db = await getMongoDb();
    const chats = db.collection("chats");
    const foreign = await chats.findOne({ sessionId, userId: { $ne: userId } }, { projection: { _id: 1 } });
    if (foreign) throw new NotFoundError("Chat session not found");
    await chats.updateOne(
        { userId, sessionId, type: "session" },
        { $setOnInsert: { userId, sessionId, type: "session", title: "New chat", titleLocked: false, activeAmendmentCount: 0, createdAt: new Date(), updatedAt: new Date() } },
        { upsert: true },
    );
}
