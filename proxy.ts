import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { signInUrlForRequest } from "@/setups/auth/redirectUrls";

const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/api/health",
  "/api/calendar/callback",
  "/manifest.webmanifest",
]);

export default clerkMiddleware(async (auth, request) => {
  if (isPublicRoute(request)) return;
  if (request.nextUrl.pathname.startsWith("/api/")) {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in required." } }, { status: 401 });
    return;
  }
  const returnUrl = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  await auth.protect({ unauthenticatedUrl: signInUrlForRequest(request.url, returnUrl || "/dashboard") });
});

export const config = {
  matcher: ["/((?!_next|socket.io|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)", "/(api|trpc)(.*)"],
};
