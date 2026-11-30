import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { verifySocketToken } from "@/setups/auth/clerk.setup";
import { AppError } from "@/types/lib/errors";
import { assertConfigured } from "@/app/config/features.config";

export function attachSocketIo(server: HttpServer): Server {
  const io = new Server(server, { cors: { origin: process.env.ALLOWED_ORIGINS?.split(",") ?? [], credentials: true } });
  const transcription = io.of("/transcription");
  transcription.use(async (socket, next) => {
    try {
      assertConfigured("clerk");
      const token = socket.handshake.auth.token;
      if (typeof token !== "string") throw new Error("Missing Clerk token");
      socket.data.userId = await verifySocketToken(token);
      next();
    } catch (error) {
      if (error instanceof AppError && error.code === "KEY_NOT_SET") {
        const handshakeError = new Error("KEY_NOT_SET: Authentication key not set.") as Error & { data?: unknown };
        handshakeError.data = { code: error.code, ...(error.details ?? {}) };
        next(handshakeError);
      } else next(error instanceof Error ? error : new Error("Unauthorized"));
    }
  });
  return io;
}
