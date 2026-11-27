import { randomUUID } from "node:crypto";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { getGoogleOAuthClient } from "@/setups/calendar/googleCalendar.setup";
import { encryptToken } from "@/app/services/calendar/tokenCrypto.service";

export async function createCalendarConnectUrl(userId: string): Promise<string> {
    const state = randomUUID();
    const db = await getMongoDb();
    await db
        .collection("calendarOAuthStates")
        .insertOne({
            state,
            userId,
            expiresAt: new Date(Date.now() + 10 * 60_000),
            createdAt: new Date(),
        });
    return getGoogleOAuthClient().generateAuthUrl({
        access_type: "offline",
        prompt: "consent",
        scope: ["https://www.googleapis.com/auth/calendar"],
        state,
    });
}

export async function finishCalendarConnect(
    code: string,
    state: string,
): Promise<string> {
    const db = await getMongoDb();
    const stateRow = await db
        .collection("calendarOAuthStates")
        .findOneAndDelete({ state, expiresAt: { $gt: new Date() } });
    if (!stateRow) throw new Error("Calendar OAuth state is invalid or expired");
    const { tokens } = await getGoogleOAuthClient().getToken(code);
    if (!tokens.access_token) throw new Error("Google did not return an access token");
    const encryptedAccessToken = encryptToken(tokens.access_token);
    const encryptedRefreshToken = tokens.refresh_token
        ? encryptToken(tokens.refresh_token)
        : undefined;
    await db.collection("calendarCredentials").updateOne(
        { userId: stateRow.userId },
        {
            $set: {
                userId: stateRow.userId,
                accessToken: encryptedAccessToken,
                ...(encryptedRefreshToken ? { refreshToken: encryptedRefreshToken } : {}),
                expiryDate: tokens.expiry_date,
                updatedAt: new Date(),
            },
        },
        { upsert: true },
    );
    return String(stateRow.userId);
}
