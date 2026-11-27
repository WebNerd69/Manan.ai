import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/services/http/response.service";
import { requireUser } from "@/setups/auth/clerk.setup";
import { listTasks, patchTask } from "@/repositories/tasks.repository";
import { NotFoundError } from "@/types/lib/errors";

const ConversationIdSchema = z.string().regex(/^[a-f\d]{24}$/iu);
const PatchTaskSchema = z.object({
    taskId: z.string().min(1).max(500),
    completed: z.boolean().optional(),
    task: z.string().trim().min(1).max(2_000).optional(),
    owner: z.string().trim().max(200).nullable().optional(),
    due: z.string().trim().max(100).nullable().optional(),
}).strict().refine((value) => Object.keys(value).some((key) => key !== "taskId"), "At least one task field must be updated");

export async function GET(request: Request) {
    try {
        const userId = await requireUser();
        const rawConversationId = new URL(request.url).searchParams.get("conversationId");
        const conversationId = rawConversationId === null ? undefined : ConversationIdSchema.parse(rawConversationId);
        return NextResponse.json({ tasks: await listTasks(userId, conversationId) });
    } catch (error) {
        return jsonError(error);
    }
}

export async function PATCH(request: Request) {
    try {
        const userId = await requireUser();
        const input = PatchTaskSchema.parse(await request.json());
        const task = await patchTask(userId, input);
        if (!task) throw new NotFoundError("Task not found");
        return NextResponse.json({ task });
    } catch (error) {
        return jsonError(error);
    }
}
