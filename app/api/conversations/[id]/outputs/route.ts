import { NextResponse } from "next/server";
import { requireUser } from "@/setups/auth/clerk.setup";
import { getConversationOutputs } from "@/services/conversations/outputs.service";
import { jsonError } from "@/app/services/http/response.service";

export async function GET(
    _request: Request,
    context: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await context.params;
        const userId = await requireUser();
        return NextResponse.json(await getConversationOutputs(userId,id));
    } catch (error) {
        return jsonError(error);
    }
}
