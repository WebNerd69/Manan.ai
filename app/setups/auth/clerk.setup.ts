import { auth, clerkClient } from "@clerk/nextjs/server";
import { verifyToken } from "@clerk/backend";
import { UnauthorizedError } from "@/types/lib/errors";
import { assertConfigured } from "@/app/config/features.config";

export async function requireUser(): Promise<string> {
    assertConfigured("clerk");
    const session = await auth();
    if (!session.userId) throw new UnauthorizedError();
    return session.userId;
}

export async function verifySocketToken(token: string): Promise<string> {
    assertConfigured("clerk");
    if (!token) throw new UnauthorizedError();
    const session = await verifyToken(token, { secretKey: process.env.CLERK_SECRET_KEY! });
    const subject = session.sub;
    if (!subject) throw new UnauthorizedError("Invalid socket token");
    return subject;
}

export { clerkClient };
