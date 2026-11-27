import { requireUser } from "@/lib/auth-user";
import connectDB, { Reminder, User } from "@/lib/db";
import { google } from "googleapis";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUser(); await connectDB();
    const { id } = await params;
    const reminder = await Reminder.findOne({ _id: id, userId });
    if (!reminder) return Response.json({ error: "Reminder not found" }, { status: 404 });
    if (reminder.googleEventId && process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
      const user = await User.findOne({ clerkId: userId }).lean() as { googleTokens?: Record<string, string> } | null;
      if (user?.googleTokens) {
        const oauth = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, process.env.GOOGLE_REDIRECT_URI); oauth.setCredentials(user.googleTokens);
        await google.calendar({ version: "v3", auth: oauth }).events.delete({ calendarId: "primary", eventId: reminder.googleEventId });
      }
    }
    reminder.status = "cancelled"; await reminder.save();
    return Response.json({ ok: true });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Unable to undo reminder" }, { status: 503 }); }
}
