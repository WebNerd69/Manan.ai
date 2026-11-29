import { NextResponse } from "next/server";
import { requireUser } from "@/setups/auth/clerk.setup";
import { jsonError } from "@/services/http/response.service";
import { DigestQuerySchema } from "@/app/types/digest";
import { getTodayDigest } from "@/services/digest/digest.service";

export async function GET(request: Request) {
  try {
    const userId = await requireUser();
    const params = new URL(request.url).searchParams;
    const query = DigestQuerySchema.parse({ range: params.get("range") ?? undefined, tz: params.get("tz") ?? undefined });
    return NextResponse.json(await getTodayDigest(userId, { range: query.range, timezone: query.tz }));
  } catch (error) { return jsonError(error); }
}
