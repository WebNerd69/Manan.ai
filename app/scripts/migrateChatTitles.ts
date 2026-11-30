import { getMongoDb, closeMongoClient } from "@/setups/db/mongodb.setup";

function fallbackTitle(value: string): string {
    return value.trim().split(/\s+/u).slice(0, 6).join(" ").replace(/["'“”‘’.,!?;:]+$/u, "").slice(0, 120) || "New chat";
}

async function main() {
    try {
        const db = await getMongoDb();
        const messages = await db.collection("chats").find({ type: { $ne: "session" }, sessionId: { $type: "string" } }).sort({ createdAt: 1 }).toArray();
        const grouped = new Map<string, typeof messages>();
        for (const row of messages) {
            const key = `${String(row.userId)}\u0000${String(row.sessionId)}`;
            grouped.set(key, [...(grouped.get(key) ?? []), row]);
        }
        for (const rows of grouped.values()) {
            const firstUser = rows.find((row) => row.role === "user");
            const latest = rows[rows.length - 1];
            const hasAssistant = rows.some((row) => row.role === "assistant");
            const userId = String(rows[0].userId);
            const sessionId = String(rows[0].sessionId);
            await db.collection("chats").updateOne(
                { userId, sessionId, type: "session" },
                { $setOnInsert: { userId, sessionId, type: "session", title: "New chat", titleLocked: false, createdAt: rows[0].createdAt ?? new Date() }, $set: { updatedAt: latest.updatedAt ?? latest.createdAt ?? new Date(), lastMessagePreview: String(latest.content ?? "").slice(0, 180) } },
                { upsert: true },
            );
            if (hasAssistant) {
                await db.collection("chats").updateOne(
                    { userId, sessionId, type: "session", titleLocked: { $ne: true } },
                    { $set: { title: fallbackTitle(String(firstUser?.content ?? "")), titleLocked: true } },
                );
            }
        }
        process.stdout.write(`Migrated ${grouped.size} chat titles.\n`);
    } finally { await closeMongoClient(); }
}

void main().catch((error: unknown) => { process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`); process.exitCode = 1; });
