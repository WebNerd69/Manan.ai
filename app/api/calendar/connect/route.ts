import { NextResponse } from "next/server";
import { requireUser } from "@/app/setups/auth/clerk.setup";
import {
    createCalendarConnectUrl,
    getCalendarAppOrigin,
} from "@/app/services/calendar/calendarOAuth.service";
import { jsonError } from "@/app/services/http/response.service";

export async function GET(request: Request) {
    try {
        const returnOrigin = getCalendarAppOrigin(request.url);
        const url = await createCalendarConnectUrl(await requireUser(), returnOrigin);
        return NextResponse.json({ url });
    } catch (error) {
        return jsonError(error);
    }
}
