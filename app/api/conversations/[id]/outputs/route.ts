import { NextResponse } from "next/server";
import { requireUser } from "@/setups/auth/clerk.setup";
import { getOutputsForConversation } from "@/repositories/outputs.repository";
import { getConversation } from "@/repositories/conversations.repository";
import { NotFoundError } from "@/types/lib/errors";
import { jsonError } from "@/app/services/http/response.service";

export async function GET(
    _request: Request,
    context: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await context.params;
        const userId = await requireUser();
        if (!(await getConversation(userId, id)))
            throw new NotFoundError("Conversation not found");
        const records = await getOutputsForConversation(userId, id);
        const grouped: Record<string, typeof records> = {};
        for (const record of records) {
            const nodeId = String(record.nodeId);
            grouped[nodeId] = [...(grouped[nodeId] ?? []), record];
        }
        return NextResponse.json(grouped);
    } catch (error) {
        return jsonError(error);
    }
}
