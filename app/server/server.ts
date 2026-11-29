import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { AsyncLocalStorage } from "node:async_hooks";
import { loadEnvConfig } from "@next/env";
import { AudioChunkSchema, SessionResumeRequestSchema, SessionStartSchema, SessionStopSchema, type TranscriptSegmentSchema } from "@/app/types/events";
import type { z } from "zod";
import { attachSocketIo } from "@/app/setups/realtime/socketio.setup";
import { getEnv } from "@/app/config/env.config";
import { createAssemblyAiSession, type AssemblyAiRealtimeSession, type AssemblyTurn } from "@/app/setups/transcription/assemblyai.setup";
import { logger } from "@/app/types/lib/logger";
import { STREAMING_LANGUAGE_CODES } from "@/app/config/transcriptionCapabilities.config";

type EmitClientEvent = (event: string, payload: unknown) => void;
type TranscriptSegment = z.infer<typeof TranscriptSegmentSchema>;
type ActiveSession = {
    userId: string;
    sessionId: string;
    socketId: string;
    emit: EmitClientEvent;
    transcriber?: AssemblyAiRealtimeSession;
    languageCodes?: string[];
    keyterms?: string[];
    turns: Map<number, string>;
    turnSegments: Map<number, TranscriptSegment[]>;
    lastAudioSeq: number;
    lastReceivedSeq: number;
    queuedAudio: Map<number, Uint8Array>;
    transcriptSeq: number;
    lastTurnOrder: number;
    turnOrderOffset: number;
    upstreamStartSeq: number;
    hasConnected: boolean;
    reconnecting: boolean;
    reconnectAttempt: number;
    reconnectExhausted: boolean;
    closing: boolean;
    lowConfidence: boolean;
    disconnectTimer?: ReturnType<typeof setTimeout>;
    reconnectTimer?: ReturnType<typeof setTimeout>;
};

const DISCONNECT_GRACE_MS = 15_000;
const MAX_UPSTREAM_RETRIES = 8;
const LIVE_LANGUAGE_CODES = new Set<string>(STREAMING_LANGUAGE_CODES);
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

function toSegments(turn: AssemblyTurn, offsetMs: number): TranscriptSegment[] {
    return turn.words.flatMap((word) => word.start === undefined || word.end === undefined ? [] : [{
        text: word.text,
        startMs: word.start + offsetMs,
        endMs: word.end + offsetMs,
        confidence: word.confidence,
    }]);
}

function emitTurn(session: ActiveSession, turn: AssemblyTurn): void {
    const globalTurnOrder = session.turnOrderOffset + turn.turn_order;
    session.lastTurnOrder = Math.max(session.lastTurnOrder, globalTurnOrder);
    session.turns.set(globalTurnOrder, turn.transcript);
    const segments = toSegments(turn, session.upstreamStartSeq * 50);
    session.turnSegments.set(globalTurnOrder, segments);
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

function scheduleUpstreamReconnect(key: string, session: ActiveSession): void {
    if (sessions.get(key) !== session || session.closing || session.reconnectTimer || session.reconnectExhausted) return;
    session.reconnecting = true;
    session.emit("session:reconnecting", {
        sessionId: session.sessionId,
        message: { text: "Reconnecting…", tone: "warning" },
    });
    if (session.reconnectAttempt >= MAX_UPSTREAM_RETRIES) {
        session.reconnectExhausted = true;
        session.emit("transcription:error", { code: "ASSEMBLYAI_RECONNECT_FAILED", message: "Live transcription could not reconnect. Stop and retry this recording." });
        return;
    }
    const delayMs = Math.min(250 * (2 ** session.reconnectAttempt), 8_000);
    session.reconnectAttempt += 1;
    session.reconnectTimer = setTimeout(() => {
        session.reconnectTimer = undefined;
        void connectUpstream(key, session, true).catch((error: unknown) => {
            logger.warn("Could not reconnect AssemblyAI stream", {
                sessionId: session.sessionId,
                message: error instanceof Error ? error.message : String(error),
            });
            scheduleUpstreamReconnect(key, session);
        });
    }, delayMs);
}

async function connectUpstream(key: string, session: ActiveSession, reconnecting: boolean): Promise<void> {
    if (sessions.get(key) !== session || session.closing) return;
    const queuedSequence = [...session.queuedAudio.keys()].sort((left, right) => left - right)[0];
    const firstSequence = queuedSequence ?? session.lastReceivedSeq + 1;
    session.upstreamStartSeq = firstSequence;
    session.turnOrderOffset = session.lastTurnOrder + 1;
    let transcriber: AssemblyAiRealtimeSession;
    transcriber = createAssemblyAiSession(
        (turn) => {
            if (session.transcriber === transcriber) emitTurn(session, turn);
        },
        (message) => logger.warn("AssemblyAI upstream reported an error", { sessionId: session.sessionId, message }),
        {
            languageCodes: session.languageCodes,
            keyterms: session.keyterms,
            onClosed: () => {
                if (session.transcriber === transcriber && session.hasConnected) scheduleUpstreamReconnect(key, session);
            },
        },
    );
    session.transcriber = transcriber;
    await transcriber.connect();
    if (sessions.get(key) !== session || session.closing) {
        await transcriber.stop();
        return;
    }
    session.hasConnected = true;
    session.reconnecting = false;
    session.reconnectAttempt = 0;
    session.reconnectExhausted = false;
    if (reconnecting) {
        session.emit("session:upstream-ready", {
            sessionId: session.sessionId,
            message: { text: "Live transcription reconnected.", tone: "success" },
        });
    }
    await flushQueuedAudio(key, session, transcriber);
}

async function flushQueuedAudio(key: string, session: ActiveSession, transcriber: AssemblyAiRealtimeSession): Promise<void> {
    for (const [seq, audio] of [...session.queuedAudio.entries()].sort(([left], [right]) => left - right)) {
        if (session.closing || session.transcriber !== transcriber || !transcriber.isOpen) return;
        try {
            transcriber.sendAudio(audio);
        } catch {
            scheduleUpstreamReconnect(key, session);
            return;
        }
        session.queuedAudio.delete(seq);
        session.lastAudioSeq = seq;
        session.emit("audio:ack", { sessionId: session.sessionId, seq });
    }
}

async function stopSession(key: string, session: ActiveSession): Promise<void> {
    if (sessions.get(key) !== session) return;
    session.closing = true;
    sessions.delete(key);
    if (session.disconnectTimer) clearTimeout(session.disconnectTimer);
    if (session.reconnectTimer) clearTimeout(session.reconnectTimer);
    try {
        await session.transcriber?.stop();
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
    // Next 16 reads AsyncLocalStorage from globalThis during module initialization.
    // Node exposes it through node:async_hooks, so install it before loading Next.
    if (typeof globalThis.AsyncLocalStorage !== "function") Object.assign(globalThis, { AsyncLocalStorage });
    const { default: next } = await import("next");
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
            const acceptedLanguages = parsed.data.languageCodes?.filter((code) => LIVE_LANGUAGE_CODES.has(code));
            const ignoredLanguages = parsed.data.languageCodes?.filter((code) => !LIVE_LANGUAGE_CODES.has(code)) ?? [];
            if (ignoredLanguages.length) socket.emit("transcription:warning", { sessionId, code: "LANGUAGE_HINT_UNSUPPORTED", message: "Some selected languages are not supported for live captions. They will be transcribed after recording." });
            active = {
                userId, sessionId, socketId: socket.id, emit,
                languageCodes: acceptedLanguages,
                keyterms: parsed.data.keyterms,
                turns: new Map(), turnSegments: new Map(), lastAudioSeq: -1,
                lastReceivedSeq: -1, queuedAudio: new Map(), transcriptSeq: 0,
                lastTurnOrder: -1, turnOrderOffset: 0, upstreamStartSeq: 0,
                hasConnected: false, reconnecting: false, reconnectAttempt: 0,
                reconnectExhausted: false, closing: false, lowConfidence: false,
            };
            sessions.set(key, active);
            try {
                await connectUpstream(key, active, false);
                await socket.join(key);
                socket.emit("session:ready", { sessionId, message: { text: "Listening…", tone: "info" } });
            } catch (error) {
                active.closing = true;
                sessions.delete(key);
                if (active.reconnectTimer) clearTimeout(active.reconnectTimer);
                await active.transcriber?.stop().catch(() => undefined);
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
            if (seq <= active.lastReceivedSeq) return;
            if (seq !== active.lastReceivedSeq + 1) {
                socket.emit("transcription:error", { code: "AUDIO_SEQUENCE_GAP", message: `Expected audio chunk ${active.lastReceivedSeq + 1}.` });
                return;
            }
            active.lastReceivedSeq = seq;
            if (active.reconnecting || !active.transcriber?.isOpen) {
                active.queuedAudio.set(seq, audio);
                if (!active.reconnectTimer && active.hasConnected) scheduleUpstreamReconnect(sessionKey(userId, sessionId), active);
                return;
            }
            try {
                active.transcriber?.sendAudio(audio);
                active.lastAudioSeq = seq;
                socket.emit("audio:ack", { sessionId, seq });
            } catch (error) {
                active.queuedAudio.set(seq, audio);
                scheduleUpstreamReconnect(sessionKey(userId, sessionId), active);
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

    server.listen(env.PORT, "0.0.0.0", () => {
        const localUrls = [
            `http://localhost:${env.PORT}`,
            ...Object.values(networkInterfaces()).flatMap((interfaces) =>
                (interfaces ?? [])
                    .filter((address) => address.family === "IPv4" && !address.internal)
                    .map((address) => `http://${address.address}:${env.PORT}`),
            ),
        ];
        logger.info("Manan AI server listening", { urls: [...new Set(localUrls)].join(", "), dev });
    });
}

void main().catch((error: unknown) => {
    logger.error("Server failed to start", { message: error instanceof Error ? error.message : String(error) });
    process.exitCode = 1;
});
