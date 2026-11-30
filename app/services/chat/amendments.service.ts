import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { addLangCacheEntry } from "@/setups/cache/redisIrisLangCache.setup";
import { NotFoundError, ValidationError } from "@/types/lib/errors";

export const ChatAmendmentInputSchema = z.object({
    instruction: z.string().trim().min(1).max(500),
    type: z.enum(["correction", "preference", "note"]),
    trigger: z.enum(["user_request", "model_judgment"]),
    sourceMessageId: z.string().uuid(),
    targetConversationId: z.string().optional(),
    targetSection: z.string().max(120).optional(),
});

export async function listChatAmendments(userId: string, chatSessionId: string) {
    const db = await getMongoDb();
    return db.collection("chatAmendments").find({ userId, chatSessionId, status: "active" }).sort({ createdAt: 1 }).toArray();
}

export async function appendChatInstruction(userId: string, chatSessionId: string, input: unknown) {
    const parsed = ChatAmendmentInputSchema.parse(input);
    const db = await getMongoDb();
    const collection = db.collection("chatAmendments");
    const normalized = parsed.instruction.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    const activeRows = await collection.find({ userId, chatSessionId, status: "active" }).toArray();
    const duplicate = activeRows.find((row) => {
        const prior = String(row.normalized ?? "");
        const smaller = prior.length <= normalized.length ? prior : normalized;
        const larger = prior.length > normalized.length ? prior : normalized;
        return prior === normalized || (smaller.length >= 24 && larger.includes(smaller) && smaller.length / larger.length >= 0.85);
    });
    if (duplicate) return duplicate;
    const reserved = await db.collection("chats").updateOne(
        { userId, sessionId: chatSessionId, type: "session", $or: [{ activeAmendmentCount: { $lt: 30 } }, { activeAmendmentCount: { $exists: false } }] },
        { $inc: { activeAmendmentCount: 1 } },
    );
    if (!reserved.matchedCount) throw new ValidationError("This chat has reached its 30 active notes limit.");
    const id = randomUUID();
    const row = { id, userId, chatSessionId, ...(parsed.targetConversationId ? { targetConversationId: parsed.targetConversationId } : {}), ...(parsed.targetSection ? { targetSection: parsed.targetSection } : {}), instruction: parsed.instruction, type: parsed.type, trigger: parsed.trigger, sourceMessageId: parsed.sourceMessageId, normalized, status: "active", createdAt: new Date() };
    try { await collection.insertOne(row); }
    catch (error) {
        await db.collection("chats").updateOne({ userId, sessionId: chatSessionId, type: "session" }, { $inc: { activeAmendmentCount: -1 } });
        const winner = await collection.findOne({ userId, chatSessionId, status: "active", normalized });
        if (winner) return winner;
        throw error;
    }
    try {
        await addLangCacheEntry({ id, userId, conversationId: `chat:${chatSessionId}`, chatSessionId, category: "chat", sourceNode: "chatAmendment", kind: "instruction", title: "Chat-specific instruction", markdown: parsed.instruction, contextSummary: parsed.instruction, language: "user-provided", createdAt: row.createdAt.toISOString() });
    } catch { /* MongoDB remains the source of truth; the full overlay is loaded from Mongo on every turn. */ }
    return row;
}

export async function revokeChatInstruction(userId: string, chatSessionId: string, id: string) {
    const db = await getMongoDb();
    const result = await db.collection("chatAmendments").updateOne({ userId, chatSessionId, id, status: "active" }, { $set: { status: "revoked", revokedAt: new Date() } });
    if (!result.matchedCount) throw new NotFoundError("Chat note not found");
    await db.collection("chats").updateOne({ userId, sessionId: chatSessionId, type: "session" }, { $inc: { activeAmendmentCount: -1 } });
    return { id, status: "revoked" as const };
}
