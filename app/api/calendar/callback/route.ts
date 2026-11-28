import { NextResponse } from "next/server";
import { finishCalendarConnect } from "@/app/services/calendar/calendarOAuth.service";
import { flushPendingReminders } from "@/app/services/reminders/reminders.service";

export async function GET(request: Request) {
    const url = new URL(request.url);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (!code || !state)
        return NextResponse.json(
            {
                error: {
                    code: "INVALID_OAUTH_CALLBACK",
                    message: "Missing OAuth code or state",
                },
            },
            { status: 400 },
        );
    try {
        const userId = await finishCalendarConnect(code, state);
        await flushPendingReminders(userId);
        return NextResponse.redirect(new URL("/reminders?calendar=connected", url.origin));
    } catch {
        return NextResponse.redirect(new URL("/reminders?calendar=error", url.origin));
    }
}
