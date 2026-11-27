import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/setups/auth/clerk.setup";
import { conversationService } from "@/app/services/conversations/conversations.service";
import { jsonError } from "@/app/services/http/response.service";
import { TranscriptSegmentSchema } from "@/app/types/events";

const CreateConversationSchema = z
    .object({
        text: z.string().max(100_000).optional(),
        sessionId: z.string().min(1).optional(),
        language: z.string().optional(),
        segments: z.array(TranscriptSegmentSchema).max(50_000).optional(),
        outputLanguage: z.string().default("English"),
        userTimezone: z.string().default("Asia/Kolkata"),
    })
    .refine(
        (value) => value.text !== undefined || value.sessionId !== undefined,
        "Provide transcript text or sessionId",
    );

export async function POST(request: Request) {
    try {
        const userId = await requireUser();
        const input = CreateConversationSchema.parse(await request.json());
        return NextResponse.json(await conversationService.create(userId, input), {
            status: 201,
        });
    } catch (error) {
        return jsonError(error);
    }
}

export async function GET() {
    try {
        return NextResponse.json(await conversationService.list(await requireUser()));
    } catch (error) {
        return jsonError(error);
    }
}
