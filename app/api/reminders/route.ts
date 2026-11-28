import { NextResponse } from "next/server";
import { requireUser } from "@/setups/auth/clerk.setup";
import { listReminders } from "@/app/services/reminders/reminders.service";
import { jsonError } from "@/app/services/http/response.service";
import { z } from "zod";

const ConversationIdSchema = z.string().regex(/^[a-f\d]{24}$/iu);

export async function GET(request: Request) {
    try {
        const userId = await requireUser();
        const rawConversationId = new URL(request.url).searchParams.get("conversationId");
        const conversationId = rawConversationId ? ConversationIdSchema.parse(rawConversationId) : undefined;
        return NextResponse.json({ reminders: await listReminders(userId, conversationId) });
    } catch (error) {
        return jsonError(error);
    }
}
