import { NextResponse } from "next/server";
import { requireUser } from "@/setups/auth/clerk.setup";
import { listReminders } from "@/app/services/reminders/reminders.service";
import { jsonError } from "@/app/services/http/response.service";

export async function GET() {
    try {
        return NextResponse.json({ reminders: await listReminders(await requireUser()) });
    } catch (error) {
        return jsonError(error);
    }
}
