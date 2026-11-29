import { NextResponse } from "next/server";
import {
    finishCalendarConnect,
    getCalendarAppOrigin,
    getCalendarConnectReturnOrigin,
} from "@/app/services/calendar/calendarOAuth.service";
import { flushPendingReminders } from "@/app/services/reminders/reminders.service";
import { logger } from "@/app/types/lib/logger";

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
    const returnOrigin = getCalendarAppOrigin(
        await getCalendarConnectReturnOrigin(state) ?? request.url,
    );
    let userId: string;
    try {
        userId = await finishCalendarConnect(code, state);
    } catch (error) {
        logger.error("Calendar OAuth callback failed", {
            error: error instanceof Error ? error.message : String(error),
        });
        return NextResponse.redirect(new URL("/reminders?calendar=error", returnOrigin));
    }
    try {
        await flushPendingReminders(userId);
    } catch (error) {
        logger.warn("Calendar connected, but pending reminders could not be flushed", {
            userId,
            error: error instanceof Error ? error.message : String(error),
        });
    }
    return NextResponse.redirect(new URL("/reminders?calendar=connected", returnOrigin));
}
