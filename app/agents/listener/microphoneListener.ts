import { io, type Socket } from "socket.io-client";
import { z } from "zod";
import {
    AudioAckSchema,
    SessionReadySchema,
    SessionResumedSchema,
    TranscriptFinalSchema,
    TranscriptPartialSchema,
} from "@/app/types/events";

type ServerEvents = {
    "session:ready": (event: z.infer<typeof SessionReadySchema>) => void;
    "session:resumed": (event: z.infer<typeof SessionResumedSchema>) => void;
    "audio:ack": (event: z.infer<typeof AudioAckSchema>) => void;
    "transcript:partial": (event: z.infer<typeof TranscriptPartialSchema>) => void;
    "transcript:final": (event: z.infer<typeof TranscriptFinalSchema>) => void;
    "transcription:error": (event: { code: string; message: string }) => void;
};

type ClientEvents = {
    "session:start": (event: { sessionId: string }) => void;
    "session:resume": (event: { sessionId: string; lastSeq: number }) => void;
    "audio:chunk": (event: { sessionId: string; seq: number; audio: Uint8Array }) => void;
    "session:stop": (event: { sessionId: string }) => void;
};

export type MicrophoneListenerOptions = {
    serverUrl: string;
    clerkToken: string;
    sessionId: string;
    onPartial?: (event: z.infer<typeof TranscriptPartialSchema>) => void;
    onFinal?: (event: z.infer<typeof TranscriptFinalSchema>) => void;
    onError?: (error: Error) => void;
};

export type MicrophoneListener = { stop(): Promise<void> };

const SAMPLE_RATE = 16_000;
const CHUNK_SAMPLES = 800; // 50 ms at 16 kHz
const MAX_PENDING_CHUNKS = 240;

function resampleTo16k(input: Float32Array, sourceRate: number): Float32Array {
    if (sourceRate === SAMPLE_RATE) return input;
    const length = Math.floor(input.length * SAMPLE_RATE / sourceRate);
    const output = new Float32Array(length);
    const ratio = sourceRate / SAMPLE_RATE;
    for (let index = 0; index < length; index += 1) {
        const sourcePosition = index * ratio;
        const left = Math.floor(sourcePosition);
        const right = Math.min(left + 1, input.length - 1);
        const fraction = sourcePosition - left;
        output[index] = input[left] * (1 - fraction) + input[right] * fraction;
    }
    return output;
}

function encodePcm16Le(input: Float32Array): Uint8Array {
    const bytes = new Uint8Array(input.length * 2);
    const view = new DataView(bytes.buffer);
    for (let index = 0; index < input.length; index += 1) {
        const sample = Math.max(-1, Math.min(1, input[index]));
        view.setInt16(index * 2, Math.round(sample < 0 ? sample * 0x8000 : sample * 0x7fff), true);
    }
    return bytes;
}

export async function startMicrophoneListener(options: MicrophoneListenerOptions): Promise<MicrophoneListener> {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Microphone capture requires a supported browser and a secure page");
    const media = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    let audioContext: AudioContext;
    try { audioContext = new AudioContext({ sampleRate: SAMPLE_RATE }); }
    catch { audioContext = new AudioContext(); }

    const socket: Socket<ServerEvents, ClientEvents> = io(`${options.serverUrl.replace(/\/$/u, "")}/transcription`, {
        autoConnect: false,
        auth: { token: options.clerkToken },
        transports: ["websocket"],
    });
    const pending = new Map<number, Uint8Array>();
    const samples = new Float32Array(CHUNK_SAMPLES);
    let sampleCount = 0;
    let nextSeq = 0;
    let lastAck = -1;
    let captureStarted = false;
    let stopped = false;
    let stopRequested = false;
    let stopSent = false;
    let processor: ScriptProcessorNode | undefined;
    let source: MediaStreamAudioSourceNode | undefined;
    let finalReceived: (() => void) | undefined;

    const reportError = (error: Error) => options.onError?.(error);
    const flushPending = () => {
        if (!socket.connected) return;
        for (const [seq, audio] of pending) socket.emit("audio:chunk", { sessionId: options.sessionId, seq, audio });
    };
    const sendStopWhenDrained = () => {
        if (stopRequested && !stopSent && socket.connected && pending.size === 0) {
            stopSent = true;
            socket.emit("session:stop", { sessionId: options.sessionId });
        }
    };
    const startCapture = () => {
        if (captureStarted || stopped) return;
        captureStarted = true;
        source = audioContext.createMediaStreamSource(media);
        processor = audioContext.createScriptProcessor(4096, 1, 1);
        processor.onaudioprocess = (event) => {
            if (stopped) return;
            const converted = resampleTo16k(event.inputBuffer.getChannelData(0), audioContext.sampleRate);
            for (const value of converted) {
                samples[sampleCount] = value;
                if (pending.size >= MAX_PENDING_CHUNKS) {
                    reportError(new Error("Audio upload is paused because the connection is unavailable"));
                    return;
                }
                sampleCount += 1;
                if (sampleCount === CHUNK_SAMPLES) {
                    const audio = encodePcm16Le(samples);
                    pending.set(nextSeq, audio);
                    socket.emit("audio:chunk", { sessionId: options.sessionId, seq: nextSeq, audio });
                    nextSeq += 1;
                    sampleCount = 0;
                }
            }
        };
        source.connect(processor);
        processor.connect(audioContext.destination);
    };

    const ready = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("Timed out starting the transcription session")), 15_000);
        socket.once("session:ready", (payload) => {
            const parsed = SessionReadySchema.safeParse(payload);
            if (!parsed.success) { clearTimeout(timeout); reject(new Error("Invalid transcription session response")); return; }
            clearTimeout(timeout);
            startCapture();
            resolve();
        });
        socket.once("connect_error", (error) => { clearTimeout(timeout); reject(error); });
        socket.on("session:resumed", (payload) => {
            const parsed = SessionResumedSchema.safeParse(payload);
            if (!parsed.success) return;
            lastAck = Math.max(lastAck, parsed.data.lastSeq);
            for (const seq of pending.keys()) if (seq <= lastAck) pending.delete(seq);
            nextSeq = Math.max(nextSeq, lastAck + 1);
            flushPending();
            sendStopWhenDrained();
        });
        socket.on("audio:ack", (payload) => {
            const parsed = AudioAckSchema.safeParse(payload);
            if (!parsed.success) return;
            pending.delete(parsed.data.seq);
            lastAck = Math.max(lastAck, parsed.data.seq);
            sendStopWhenDrained();
        });
        socket.on("transcript:partial", (payload) => {
            const parsed = TranscriptPartialSchema.safeParse(payload);
            if (parsed.success) options.onPartial?.(parsed.data);
        });
        socket.on("transcript:final", (payload) => {
            const parsed = TranscriptFinalSchema.safeParse(payload);
            if (parsed.success) options.onFinal?.(parsed.data);
            finalReceived?.();
        });
        socket.on("transcription:error", (payload) => reportError(new Error(payload.message)));
        socket.on("connect", () => {
            if (captureStarted) socket.emit("session:resume", { sessionId: options.sessionId, lastSeq: lastAck });
            else socket.emit("session:start", { sessionId: options.sessionId });
        });
    });

    try {
        socket.connect();
        await ready;
    } catch (error) {
        socket.disconnect();
        media.getTracks().forEach((track) => track.stop());
        await audioContext.close();
        throw error;
    }

    return {
        async stop() {
            if (stopped) return;
            stopped = true;
            processor?.disconnect();
            source?.disconnect();
            media.getTracks().forEach((track) => track.stop());
            if (sampleCount > 0 && pending.size < MAX_PENDING_CHUNKS) {
                const tail = encodePcm16Le(samples.slice(0, sampleCount));
                pending.set(nextSeq, tail);
                socket.emit("audio:chunk", { sessionId: options.sessionId, seq: nextSeq, audio: tail });
                nextSeq += 1;
            }
            const completed = new Promise<void>((resolve) => {
                const timeout = setTimeout(resolve, 5_000);
                finalReceived = () => { clearTimeout(timeout); resolve(); };
            });
            stopRequested = true;
            flushPending();
            sendStopWhenDrained();
            await completed;
            socket.disconnect();
            await audioContext.close();
        },
    };
}
