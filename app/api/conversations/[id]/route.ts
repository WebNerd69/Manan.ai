import { NextResponse } from "next/server";
import { requireUser } from "@/setups/auth/clerk.setup";
import { conversationService } from "@/app/services/conversations/conversations.service";
import { jsonError } from "@/app/services/http/response.service";

export async function GET(
    _request: Request,
    context: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await context.params;
        return NextResponse.json(
            await conversationService.detail(await requireUser(), id),
        );
    } catch (error) {
        return jsonError(error);
    }
}
