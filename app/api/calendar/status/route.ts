import { NextResponse } from "next/server";
import { requireUser } from "@/setups/auth/clerk.setup";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { jsonError } from "@/services/http/response.service";

export async function GET() {
    try {
        const userId = await requireUser();
        const db = await getMongoDb();
        const credential = await db.collection("calendarCredentials").findOne(
            { userId },
            { projection: { _id: 1 } },
        );
        return NextResponse.json({ connected: Boolean(credential) });
    } catch (error) {
        return jsonError(error);
    }
}
