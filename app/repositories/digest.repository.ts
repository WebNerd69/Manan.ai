import { getMongoDb } from "@/setups/db/mongodb.setup";

export async function getDigestRecords(userId: string, start: Date, end: Date) {
  const db = await getMongoDb();
  const [conversations, outputs, tasks, listItems] = await Promise.all([
    db.collection("conversations").find({ userId }).project({ _id: 1, title: 1, category: 1, "transcript.text": 1, recordedAt: 1, createdAt: 1, latestRunId: 1, userTimezone: 1 }).toArray(),
    db.collection("outputs").find({ userId, updatedAt: { $gte: start, $lt: end } }).toArray(),
    db.collection("tasks").find({ userId }).sort({ createdAt: -1 }).toArray(),
    db.collection("listItems").find({ userId }).toArray(),
  ]);
  return { conversations, outputs, tasks, listItems };
}
