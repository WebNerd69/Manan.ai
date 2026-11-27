import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/setups/auth/clerk.setup";
import { conversationService } from "@/app/services/conversations/conversations.service";
import { jsonError } from "@/app/services/http/response.service";

const CorrectionSchema = z.object({ text: z.string().min(1).max(100_000) });
export async function PATCH(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await context.params;
        const { text } = CorrectionSchema.parse(await request.json());
        return NextResponse.json(
            await conversationService.correctTranscript(await requireUser(), id, text),
        );
    } catch (error) {
        return jsonError(error);
    }
}
