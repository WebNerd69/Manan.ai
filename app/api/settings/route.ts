import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/services/http/response.service";
import { requireUser } from "@/setups/auth/clerk.setup";
import { getUserSettings, updateUserSettings } from "@/repositories/settings.repository";

const TimezoneSchema = z.string().trim().min(1).max(100).refine((value) => {
    try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; }
    catch { return false; }
}, "Enter a valid IANA timezone");
const SettingsPatchSchema = z.object({
    outputLanguage: z.string().trim().min(1).max(80).optional(),
    timezone: TimezoneSchema.optional(),
    spokenLanguages: z.array(z.string().trim().min(2).max(12)).max(12).optional(),
    keyterms: z.array(z.string().trim().min(1).max(50)).max(100).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Provide at least one setting to update");

export async function GET() {
    try {
        return NextResponse.json({ settings: await getUserSettings(await requireUser()) });
    } catch (error) {
        return jsonError(error);
    }
}

export async function PATCH(request: Request) {
    try {
        const userId = await requireUser();
        const update = SettingsPatchSchema.parse(await request.json());
        return NextResponse.json({ settings: await updateUserSettings(userId, update) });
    } catch (error) {
        return jsonError(error);
    }
}
