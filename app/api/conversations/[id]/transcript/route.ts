import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/setups/auth/clerk.setup";
import { conversationService } from "@/app/services/conversations/conversations.service";
import { jsonError } from "@/app/services/http/response.service";
import { reindexConversation } from "@/services/appContext/appContext.service";

const CorrectionSchema = z.object({ text: z.string().min(1).max(100_000) });
export async function PATCH(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await context.params;
        const { text } = CorrectionSchema.parse(await request.json());
        const userId = await requireUser();
        const result = await conversationService.correctTranscript(userId, id, text);
        await reindexConversation(userId, id);
        return NextResponse.json(result);
    } catch (error) {
        return jsonError(error);
    }
}
