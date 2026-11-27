import { createHmac, randomBytes } from "node:crypto";
import { requireUser } from "@/lib/auth-user";

export async function GET() {
  try {
    const userId = await requireUser();
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_REDIRECT_URI) return Response.json({ error: "Google Calendar OAuth is not configured" }, { status: 503 });
    const payload = Buffer.from(JSON.stringify({ userId, nonce: randomBytes(12).toString("hex"), exp: Date.now() + 10 * 60_000 })).toString("base64url");
    const secret = process.env.GOOGLE_OAUTH_STATE_SECRET ?? process.env.CLERK_SECRET_KEY ?? "";
    const signature = createHmac("sha256", secret).update(payload).digest("base64url");
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: process.env.GOOGLE_REDIRECT_URI, response_type: "code", scope: "https://www.googleapis.com/auth/calendar.events", access_type: "offline", prompt: "consent", state: `${payload}.${signature}` }).toString();
    return Response.redirect(url);
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Calendar connection failed" }, { status: 401 }); }
}
