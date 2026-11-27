import { createServer } from "node:http";
import { loadEnvConfig } from "@next/env";
import next from "next";
import { AudioChunkSchema, SessionResumeRequestSchema, SessionStartSchema, SessionStopSchema, type TranscriptSegmentSchema } from "@/app/types/events";
import type { z } from "zod";
import { attachSocketIo } from "@/app/setups/realtime/socketio.setup";
import { getEnv } from "@/app/config/env.config";
import { createAssemblyAiSession, type AssemblyAiRealtimeSession, type AssemblyTurn } from "@/app/setups/transcription/assemblyai.setup";
import { logger } from "@/app/types/lib/logger";

type EmitClientEvent = (event: string, payload: unknown) => void;
type TranscriptSegment = z.infer<typeof TranscriptSegmentSchema>;
type ActiveSession = {
    userId: string;
    sessionId: string;
    socketId: string;
    emit: EmitClientEvent;
    transcriber: AssemblyAiRealtimeSession;
    turns: Map<number, string>;
    turnSegments: Map<number, TranscriptSegment[]>;
    lastAudioSeq: number;
    transcriptSeq: number;
    lowConfidence: boolean;
    disconnectTimer?: ReturnType<typeof setTimeout>;
};

const DISCONNECT_GRACE_MS = 15_000;
const sessions = new Map<string, ActiveSession>();

function sessionKey(userId: string, sessionId: string): string {
    return `${userId}:${sessionId}`;
}

function completeTranscript(turns: Map<number, string>): string {
    return [...turns.entries()].sort(([left], [right]) => left - right).map(([, transcript]) => transcript.trim()).filter(Boolean).join(" ");
}

function meanConfidence(turn: AssemblyTurn): number | undefined {
    if (!turn.words.length) return undefined;
    return turn.words.reduce((sum, word) => sum + word.confidence, 0) / turn.words.length;
}

function toSegments(turn: AssemblyTurn): TranscriptSegment[] {
    return turn.words.flatMap((word) => word.start === undefined || word.end === undefined ? [] : [{
        text: word.text,
        startMs: word.start,
        endMs: word.end,
        confidence: word.confidence,
    }]);
}

function emitTurn(session: ActiveSession, turn: AssemblyTurn): void {
    session.turns.set(turn.turn_order, turn.transcript);
    const segments = toSegments(turn);
    session.turnSegments.set(turn.turn_order, segments);
    const confidence = meanConfidence(turn);
    session.lowConfidence ||= turn.words.some((word) => word.confidence < 0.5);
    session.transcriptSeq += 1;
    session.emit("transcript:partial", {
        sessionId: session.sessionId,
        seq: session.transcriptSeq,
        text: completeTranscript(session.turns),
        segments,
        ...(confidence === undefined ? {} : { confidence }),
        lowConfidence: confidence !== undefined && confidence < 0.6,
    });
}

async function stopSession(key: string, session: ActiveSession): Promise<void> {
    if (sessions.get(key) !== session) return;
    sessions.delete(key);
    if (session.disconnectTimer) clearTimeout(session.disconnectTimer);
    try {
        await session.transcriber.stop();
        const text = completeTranscript(session.turns);
        const segments = [...session.turnSegments.entries()].sort(([left], [right]) => left - right).flatMap(([, items]) => items);
        session.emit("transcript:final", {
            sessionId: session.sessionId,
            text,
            segments,
            quality: text.trim().length > 0 && !session.lowConfidence ? "good" : "low",
        });
    } catch (error) {
        logger.warn("AssemblyAI session did not stop cleanly", { sessionId: session.sessionId, message: error instanceof Error ? error.message : String(error) });
        session.emit("transcription:error", { code: "TRANSCRIPTION_STOP_FAILED", message: "The transcription session could not be finalized." });
    }
}

async function main(): Promise<void> {
    loadEnvConfig(process.cwd());
    const env = getEnv();
    const dev = process.env.NODE_ENV !== "production";
    const app = next({ dev, hostname: "0.0.0.0", port: env.PORT });
    await app.prepare();
    const server = createServer(app.getRequestHandler());
    const io = attachSocketIo(server);
    const transcription = io.of("/transcription");

    transcription.on("connection", (socket) => {
        const userId = String(socket.data.userId);
        const emit: EmitClientEvent = (event, payload) => socket.emit(event, payload);

        socket.on("session:start", async (raw: unknown) => {
            const parsed = SessionStartSchema.safeParse(raw);
            if (!parsed.success) { socket.emit("transcription:error", { code: "INVALID_SESSION", message: "A valid sessionId is required." }); return; }
            const { sessionId } = parsed.data;
            const key = sessionKey(userId, sessionId);
            const existing = sessions.get(key);
            if (existing) {
                if (existing.disconnectTimer) clearTimeout(existing.disconnectTimer);
                existing.disconnectTimer = undefined;
                existing.socketId = socket.id;
                existing.emit = emit;
                await socket.join(key);
                socket.emit("session:ready", { sessionId, message: { text: "Listening…", tone: "info" } });
                return;
            }

            let active: ActiveSession | undefined;
            const transcriber = createAssemblyAiSession(
                (turn) => { if (active) emitTurn(active, turn); },
                (message) => {
                    logger.error("AssemblyAI transcription error", { sessionId, message });
                    active?.emit("transcription:error", { code: "ASSEMBLYAI_ERROR", message: "Realtime transcription failed." });
                },
            );
            active = {
                userId, sessionId, socketId: socket.id, emit, transcriber,
                turns: new Map(), turnSegments: new Map(), lastAudioSeq: -1, transcriptSeq: 0, lowConfidence: false,
            };
            sessions.set(key, active);
            try {
                await transcriber.connect();
                await socket.join(key);
                socket.emit("session:ready", { sessionId, message: { text: "Listening…", tone: "info" } });
            } catch (error) {
                sessions.delete(key);
                await transcriber.stop().catch(() => undefined);
                logger.error("Could not connect to AssemblyAI", { sessionId, message: error instanceof Error ? error.message : String(error) });
                socket.emit("transcription:error", { code: "ASSEMBLYAI_CONNECT_FAILED", message: "Could not start realtime transcription." });
            }
        });

        socket.on("session:resume", async (raw: unknown) => {
            const parsed = SessionResumeRequestSchema.safeParse(raw);
            if (!parsed.success) { socket.emit("transcription:error", { code: "INVALID_SESSION", message: "Invalid transcription resume request." }); return; }
            const { sessionId } = parsed.data;
            const key = sessionKey(userId, sessionId);
            const active = sessions.get(key);
            if (!active || active.userId !== userId) {
                socket.emit("transcription:error", { code: "SESSION_EXPIRED", message: "The transcription session has expired." });
                return;
            }
            if (active.disconnectTimer) clearTimeout(active.disconnectTimer);
            active.disconnectTimer = undefined;
            active.socketId = socket.id;
            active.emit = emit;
            await socket.join(key);
            socket.emit("session:resumed", { sessionId, lastSeq: active.lastAudioSeq });
        });

        socket.on("audio:chunk", (raw: unknown) => {
            const parsed = AudioChunkSchema.safeParse(raw);
            if (!parsed.success) { socket.emit("transcription:error", { code: "INVALID_AUDIO_CHUNK", message: "Audio chunks must be non-empty PCM data under 64 KB." }); return; }
            const { sessionId, seq, audio } = parsed.data;
            const active = sessions.get(sessionKey(userId, sessionId));
            if (!active || active.userId !== userId) { socket.emit("transcription:error", { code: "SESSION_NOT_FOUND", message: "Start a transcription session before sending audio." }); return; }
            if (seq <= active.lastAudioSeq) { socket.emit("audio:ack", { sessionId, seq }); return; }
            if (seq !== active.lastAudioSeq + 1) {
                socket.emit("transcription:error", { code: "AUDIO_SEQUENCE_GAP", message: `Expected audio chunk ${active.lastAudioSeq + 1}.` });
                return;
            }
            try {
                active.transcriber.sendAudio(audio);
                active.lastAudioSeq = seq;
                socket.emit("audio:ack", { sessionId, seq });
            } catch (error) {
                socket.emit("transcription:error", { code: "AUDIO_STREAM_FAILED", message: error instanceof Error ? error.message : "Could not forward audio." });
            }
        });

        socket.on("session:stop", (raw: unknown) => {
            const parsed = SessionStopSchema.safeParse(raw);
            if (!parsed.success) return;
            const key = sessionKey(userId, parsed.data.sessionId);
            const active = sessions.get(key);
            if (active?.userId === userId) void stopSession(key, active);
        });

        socket.on("disconnect", () => {
            for (const [key, active] of sessions) {
                if (active.socketId !== socket.id) continue;
                active.disconnectTimer = setTimeout(() => void stopSession(key, active), DISCONNECT_GRACE_MS);
            }
        });
    });

    server.listen(env.PORT, "0.0.0.0", () => logger.info("Manan AI server listening", { port: env.PORT, dev }));
}

void main().catch((error: unknown) => {
    logger.error("Server failed to start", { message: error instanceof Error ? error.message : String(error) });
    process.exitCode = 1;
});
