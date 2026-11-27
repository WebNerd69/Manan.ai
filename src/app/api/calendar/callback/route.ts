import { createHmac, timingSafeEqual } from "node:crypto";
import { google } from "googleapis";
import connectDB, { User } from "@/lib/db";

export async function GET(request: Request) {
  const url = new URL(request.url); const code = url.searchParams.get("code"); const state = url.searchParams.get("state") ?? "";
  try {
    if (!code || !process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET || !process.env.GOOGLE_REDIRECT_URI) throw new Error("Google Calendar OAuth is not configured");
    const [payload, signature] = state.split(".");
    const secret = process.env.GOOGLE_OAUTH_STATE_SECRET ?? process.env.CLERK_SECRET_KEY ?? "";
    const expected = createHmac("sha256", secret).update(payload ?? "").digest(); const actual = Buffer.from(signature ?? "", "base64url");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new Error("Invalid Calendar authorization state");
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { userId: string; exp: number };
    if (claims.exp < Date.now()) throw new Error("Calendar authorization expired");
    const oauth = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, process.env.GOOGLE_REDIRECT_URI);
    const { tokens } = await oauth.getToken(code);
    await connectDB();
    await User.updateOne({ clerkId: claims.userId }, { $set: { googleTokens: tokens } }, { upsert: true });
    return Response.redirect(new URL("/?calendar=connected", request.url));
  } catch (error) { return Response.redirect(new URL(`/?calendar=error&reason=${encodeURIComponent(error instanceof Error ? error.message : "Calendar connection failed")}`, request.url)); }
}
