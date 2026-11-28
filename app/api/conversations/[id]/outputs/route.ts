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
        const conversation = await getConversation(userId, id);
        if (!conversation)
            throw new NotFoundError("Conversation not found");
        const records = await getOutputsForConversation(userId, id, conversation.activeRunId ?? conversation.latestRunId);
        const latestByNode = new Map<string, (typeof records)[number]>();
        for (const record of records) {
            const nodeId = String(record.nodeId);
            const previous = latestByNode.get(nodeId);
            const attempt = typeof record.attempt === "number" ? record.attempt : 1;
            const previousAttempt = previous && typeof previous.attempt === "number" ? previous.attempt : 1;
            if (!previous || attempt >= previousAttempt) latestByNode.set(nodeId, record);
        }
        const grouped: Record<string, typeof records> = {};
        for (const record of latestByNode.values()) {
            const nodeId = String(record.nodeId);
            grouped[nodeId] = [record];
        }
        return NextResponse.json(grouped);
    } catch (error) {
        return jsonError(error);
    }
}
