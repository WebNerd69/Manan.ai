import { requireUser } from "@/lib/auth-user";
import connectDB, { Conversation, Output, Reminder } from "@/lib/db";

export async function GET() {
  try {
    const userId = await requireUser(); await connectDB();
    const conversations = await Conversation.find({ userId }).sort({ createdAt: -1 }).limit(30).lean();
    const enriched = await Promise.all(conversations.map(async (conversation) => {
      const [output, reminders] = await Promise.all([Output.findOne({ userId, conversationId: conversation._id }).sort({ createdAt: -1 }).lean() as Promise<{ markdown?: string; data?: Record<string, string> } | null>, Reminder.find({ userId, conversationId: conversation._id }).lean()]);
      return { ...conversation, output: output?.markdown, outputs: output?.data, reminders: reminders.map((reminder) => ({ ...reminder, id: String(reminder._id) })) };
    }));
    return Response.json({ conversations: enriched });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Unable to load conversations" }, { status: 503 }); }
}
