import { randomUUID } from "node:crypto";
import { getEnv } from "@/app/config/env.config";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { getGoogleOAuthClient } from "@/setups/calendar/googleCalendar.setup";
import { encryptToken } from "@/app/services/calendar/tokenCrypto.service";

export function getCalendarAppOrigin(value: string): string {
    const origin = new URL(value);
    if (origin.protocol !== "http:" && origin.protocol !== "https:") {
        throw new Error("Calendar app origin must use HTTP or HTTPS");
    }
    if (origin.hostname === "0.0.0.0" || origin.hostname === "[::]") {
        return new URL(getEnv().GOOGLE_REDIRECT_URI).origin;
    }
    return origin.origin;
}

export async function createCalendarConnectUrl(
    userId: string,
    returnOrigin: string,
): Promise<string> {
    const state = randomUUID();
    const db = await getMongoDb();
    await db
        .collection("calendarOAuthStates")
        .insertOne({
            state,
            userId,
            returnOrigin,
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

export async function getCalendarConnectReturnOrigin(
    state: string,
): Promise<string | undefined> {
    const db = await getMongoDb();
    const stateRow = await db.collection("calendarOAuthStates").findOne(
        { state, expiresAt: { $gt: new Date() } },
        { projection: { returnOrigin: 1 } },
    );
    if (typeof stateRow?.returnOrigin !== "string") return undefined;

    const origin = new URL(stateRow.returnOrigin);
    if (
        (origin.protocol !== "http:" && origin.protocol !== "https:") ||
        origin.origin !== stateRow.returnOrigin
    ) {
        return undefined;
    }
    return getCalendarAppOrigin(origin.origin);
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
