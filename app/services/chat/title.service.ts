import { getMongoDb } from "@/setups/db/mongodb.setup";
import { getModel } from "@/setups/llm/gemini.setup";
import { logger } from "@/types/lib/logger";

export function fallbackChatTitle(firstMessage: string): string {
    return firstMessage.trim().split(/\s+/u).slice(0, 6).join(" ").replace(/["'“”‘’.,!?;:]+$/u, "").slice(0, 120) || "New chat";
}

export async function generateChatTitle(firstMessage: string, firstReply: string): Promise<string> {
    const fallback = fallbackChatTitle(firstMessage);
    try {
        const response = await getModel("fast", { temperature: 0, maxOutputTokens: 32 }).invoke([
            { role: "system", content: "Generate a descriptive noun phrase chat title in the user's language. At most 6 words. No quotes or trailing punctuation. Return only the title." },
            { role: "user", content: JSON.stringify({ firstMessage, firstReply }) },
        ], { signal: AbortSignal.timeout(3_000) });
        const raw = typeof response.content === "string" ? response.content : "";
        const clean = raw.trim().replace(/^["'“”]+|["'“”]+$/gu, "").replace(/[.!?;:,]+$/u, "").split(/\s+/u).slice(0, 6).join(" ");
        return clean || fallback;
    } catch (error) {
        logger.warn("Chat title generation failed; using first-message fallback", { message: error instanceof Error ? error.message : String(error) });
        return fallback;
    }
}

export async function lockFirstChatTitle(userId: string, sessionId: string, title: string): Promise<boolean> {
    const db = await getMongoDb();
    const session = await db.collection("chats").findOne({ userId, sessionId, type: "session" }, { projection: { _id: 1 } });
    if (!session) return false;
    const result = await db.collection("chats").updateOne(
        { _id: session._id, userId, sessionId, type: "session", titleLocked: { $ne: true } },
        { $set: { title, titleLocked: true, titleGenerationStatus: "locked", updatedAt: new Date() } },
    );
    return result.modifiedCount === 1;
}

export async function claimFirstChatTitle(userId: string, sessionId: string): Promise<boolean> {
    const db = await getMongoDb();
    const staleBefore = new Date(Date.now() - 15_000);
    const result = await db.collection("chats").updateOne(
        {
            userId,
            sessionId,
            type: "session",
            titleLocked: { $ne: true },
            $or: [
                { titleGenerationStatus: { $ne: "pending" } },
                { titleGenerationClaimedAt: { $lt: staleBefore } },
            ],
        },
        { $set: { titleGenerationStatus: "pending", titleGenerationClaimedAt: new Date() } },
    );
    return result.modifiedCount === 1;
}
