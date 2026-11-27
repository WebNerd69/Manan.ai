import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { verifySocketToken } from "@/setups/auth/clerk.setup";

export function attachSocketIo(server: HttpServer): Server {
  const io = new Server(server, { cors: { origin: process.env.ALLOWED_ORIGINS?.split(",") ?? [], credentials: true } });
  const transcription = io.of("/transcription");
  transcription.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (typeof token !== "string") throw new Error("Missing Clerk token");
      socket.data.userId = await verifySocketToken(token);
      next();
    } catch (error) { next(error instanceof Error ? error : new Error("Unauthorized")); }
  });
  return io;
}
