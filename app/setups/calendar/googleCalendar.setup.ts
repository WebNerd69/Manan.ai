import { google } from "googleapis";
import { getEnv } from "@/app/config/env.config";

export function getGoogleOAuthClient() {
    const env = getEnv();
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET)
        throw new Error("Google Calendar OAuth credentials are not configured");
    return new google.auth.OAuth2(
        env.GOOGLE_CLIENT_ID,
        env.GOOGLE_CLIENT_SECRET,
        env.GOOGLE_REDIRECT_URI,
    );
}

export function getCalendarClient(accessToken: string) {
    const authClient = getGoogleOAuthClient();
    authClient.setCredentials({ access_token: accessToken });
    return google.calendar({ version: "v3", auth: authClient });
}

export function createCalendarClient(
    authClient: ReturnType<typeof getGoogleOAuthClient>,
) {
    return google.calendar({ version: "v3", auth: authClient });
}
