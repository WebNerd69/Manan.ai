import { getMongoDb, closeMongoClient } from "@/setups/db/mongodb.setup";
import { reindexConversation } from "@/services/appContext/appContext.service";

async function main() {
    try {
        const db = await getMongoDb();
        const conversations = await db.collection("conversations").find({}).project({ _id: 1, userId: 1 }).toArray();
        for (const conversation of conversations) {
            await reindexConversation(String(conversation.userId), String(conversation._id));
        }
        process.stdout.write(`Re-indexed ${conversations.length} conversations.\n`);
    } finally { await closeMongoClient(); }
}

void main().catch((error: unknown) => { process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`); process.exitCode = 1; });
