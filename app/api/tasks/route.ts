import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/services/http/response.service";
import { requireUser } from "@/setups/auth/clerk.setup";
import { tasksService } from "@/services/tasks/tasks.service";

const ConversationIdSchema = z.string().regex(/^[a-f\d]{24}$/iu);

export async function GET(request: Request) {
    try {
        const userId = await requireUser();
        const rawConversationId = new URL(request.url).searchParams.get("conversationId");
        const conversationId = rawConversationId === null ? undefined : ConversationIdSchema.parse(rawConversationId);
        return NextResponse.json({ tasks: await tasksService.list(userId, conversationId) });
    } catch (error) {
        return jsonError(error);
    }
}
