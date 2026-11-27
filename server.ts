import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import WebSocket from "ws";
import { verifyToken } from "@clerk/backend";

const dev = process.env.NODE_ENV !== "production";
const app = next({ dev });
const handle = app.getRequestHandler();

const httpServer = createServer((req, res) => void handle(req, res));
const io = new Server(httpServer, { cors: { origin: process.env.NEXT_PUBLIC_APP_URL?.split(",") ?? true } });

io.use(async (socket, nextSocket) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token || !process.env.CLERK_SECRET_KEY) throw new Error("Sign in required");
    const claims = await verifyToken(token, { secretKey: process.env.CLERK_SECRET_KEY });
    socket.data.userId = claims.sub;
    nextSocket();
  } catch { nextSocket(new Error("Unauthorized")); }
});

io.on("connection", (socket) => {
  let provider: WebSocket | undefined;
  let sessionId = "";
  socket.on("recording:start", ({ id }: { id: string }) => {
    if (!process.env.WISPR_WS_URL || !process.env.WISPR_API_KEY) {
      socket.emit("recording:error", { message: "Wispr transcription is not configured." });
      return;
    }
    sessionId = id;
    provider = new WebSocket(process.env.WISPR_WS_URL, { headers: { Authorization: `Bearer ${process.env.WISPR_API_KEY}` } });
    provider.on("open", () => {
      provider?.send(JSON.stringify({ type: "session.start", session_id: sessionId, format: "pcm_s16le", sample_rate: 16000, language: "auto" }));
      socket.emit("recording:ready", { id });
    });
    provider.on("message", (data) => {
      try {
        const event = JSON.parse(data.toString()) as { type: string; text?: string; words?: unknown[]; language?: string; confidence?: number };
        if (event.type === "transcript.partial") socket.emit("transcript:partial", event);
        if (event.type === "transcript.final") socket.emit("transcript:final", event);
        if (event.type === "error") socket.emit("recording:error", { message: "Wispr could not process this audio session." });
      } catch { socket.emit("recording:error", { message: "Wispr returned an unreadable event." }); }
    });
    provider.on("error", () => socket.emit("recording:error", { message: "Wispr connection failed." }));
    provider.on("close", () => socket.emit("recording:provider-closed", { id }));
  });
  socket.on("audio:chunk", (chunk: ArrayBuffer | Buffer) => {
    if (provider?.readyState === WebSocket.OPEN) provider.send(Buffer.from(chunk instanceof ArrayBuffer ? new Uint8Array(chunk) : chunk));
  });
  socket.on("recording:stop", () => {
    if (provider?.readyState === WebSocket.OPEN) provider.send(JSON.stringify({ type: "session.stop", session_id: sessionId }));
  });
  socket.on("disconnect", () => { if (provider?.readyState === WebSocket.OPEN) provider.close(); });
});

async function start() {
  await app.prepare();
  const port = Number(process.env.PORT ?? 3000);
  httpServer.listen(port, () => console.info(`Manan AI listening on http://localhost:${port}`));
}

void start().catch((error) => {
  console.error("Failed to start Manan AI:", error);
  process.exitCode = 1;
});
