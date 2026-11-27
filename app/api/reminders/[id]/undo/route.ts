import { NextResponse } from "next/server";
import { requireUser } from "@/setups/auth/clerk.setup";
import { undoReminder } from "@/app/services/reminders/reminders.service";
import { jsonError } from "@/app/services/http/response.service";

export async function POST(
    _request: Request,
    context: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await context.params;
        return NextResponse.json(await undoReminder(await requireUser(), id));
    } catch (error) {
        return jsonError(error);
    }
}
