import { NextResponse } from "next/server";
import { requireUser } from "@/app/setups/auth/clerk.setup";
import { createCalendarConnectUrl } from "@/app/services/calendar/calendarOAuth.service";
import { jsonError } from "@/app/services/http/response.service";

export async function GET() {
    try {
        const url = await createCalendarConnectUrl(await requireUser());
        return NextResponse.json({ url });
    } catch (error) {
        return jsonError(error);
    }
}
