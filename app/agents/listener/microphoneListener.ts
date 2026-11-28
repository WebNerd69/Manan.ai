import { io, type Socket } from "socket.io-client";
import { z } from "zod";
import {
    AudioAckSchema,
    SessionReadySchema,
    SessionReconnectingSchema,
    SessionResumedSchema,
    SessionUpstreamReadySchema,
    TranscriptionErrorSchema,
    TranscriptionWarningSchema,
    TranscriptFinalSchema,
    TranscriptPartialSchema,
} from "@/app/types/events";

type ServerEvents = {
    "session:ready": (event: z.infer<typeof SessionReadySchema>) => void;
    "session:resumed": (event: z.infer<typeof SessionResumedSchema>) => void;
    "session:reconnecting": (event: z.infer<typeof SessionReconnectingSchema>) => void;
    "session:upstream-ready": (event: z.infer<typeof SessionUpstreamReadySchema>) => void;
    "audio:ack": (event: z.infer<typeof AudioAckSchema>) => void;
    "transcript:partial": (event: z.infer<typeof TranscriptPartialSchema>) => void;
    "transcript:final": (event: z.infer<typeof TranscriptFinalSchema>) => void;
    "transcription:error": (event: z.infer<typeof TranscriptionErrorSchema>) => void;
    "transcription:warning": (event: z.infer<typeof TranscriptionWarningSchema>) => void;
};

type ClientEvents = {
    "session:start": (event: { sessionId: string; languageCodes?: string[]; keyterms?: string[] }) => void;
    "session:resume": (event: { sessionId: string; lastSeq: number }) => void;
    "audio:chunk": (event: { sessionId: string; seq: number; audio: Uint8Array }) => void;
    "session:stop": (event: { sessionId: string }) => void;
};

export type MicrophoneListenerOptions = {
    serverUrl: string;
    clerkToken?: string;
    getToken?: () => Promise<string | null>;
    sessionId: string;
    inputDeviceId?: string;
    languageCodes?: string[];
    keyterms?: string[];
    onMediaStream?: (stream: MediaStream) => void;
    onLevel?: (level: number) => void;
    onPartial?: (event: z.infer<typeof TranscriptPartialSchema>) => void;
    onFinal?: (event: z.infer<typeof TranscriptFinalSchema>) => void;
    onConnectionStatus?: (status: "connecting" | "connected" | "reconnecting") => void;
    onWarning?: (message: string) => void;
    onAuthExpired?: () => void;
    onError?: (error: Error) => void;
};

export type MicrophoneListener = { stop(): Promise<void>; dispose(): void; switchInputDevice(deviceId?: string): Promise<void> };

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
    const getMicrophone = (deviceId?: string) => navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(deviceId && deviceId !== "default" ? { deviceId: { exact: deviceId } } : {}) },
    });
    let media = await getMicrophone(options.inputDeviceId);
    options.onMediaStream?.(media);
    let audioContext: AudioContext;
    try { audioContext = new AudioContext({ sampleRate: SAMPLE_RATE }); }
    catch { audioContext = new AudioContext(); }

    const socket: Socket<ServerEvents, ClientEvents> = io(`${options.serverUrl.replace(/\/$/u, "")}/transcription`, {
        autoConnect: false,
        auth: (callback) => {
            void (async () => {
                const token = options.getToken ? await options.getToken() : options.clerkToken ?? null;
                callback({ token });
            })().catch((error: unknown) => reportError(error instanceof Error ? error : new Error("Could not refresh sign-in token.")));
        },
        transports: ["websocket"],
    });
    const pending = new Map<number, Uint8Array>();
    const samples = new Float32Array(CHUNK_SAMPLES);
    let sampleCount = 0;
    let nextSeq = 0;
    let lastAck = -1;
    let captureStarted = false;
    let stopped = false;
    let stopping = false;
    let stopRequested = false;
    let stopSent = false;
    let processor: AudioWorkletNode | undefined;
    let muteOutput: GainNode | undefined;
    let source: MediaStreamAudioSourceNode | undefined;
    let finalReceived: (() => void) | undefined;
    let lastLevelUpdate = 0;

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
    const appendSamples = (chunk: Float32Array) => {
        if (stopped) return;
        const converted = resampleTo16k(chunk, audioContext.sampleRate);
        for (const value of converted) {
            if (pending.size >= MAX_PENDING_CHUNKS) {
                reportError(new Error("Audio upload is paused because the connection is unavailable"));
                return;
            }
            samples[sampleCount] = value;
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
    const startCapture = async () => {
        if (captureStarted || stopped) return;
        captureStarted = true;
        if (!audioContext.audioWorklet) throw new Error("This browser does not support AudioWorklet microphone capture.");
        await audioContext.audioWorklet.addModule("/audio-capture.worklet.js");
        source = audioContext.createMediaStreamSource(media);
        processor = new AudioWorkletNode(audioContext, "manan-audio-capture", {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [1],
        });
        muteOutput = audioContext.createGain();
        muteOutput.gain.value = 0;
        processor.port.onmessage = (message: MessageEvent<{ type: string; samples?: Float32Array }>) => {
            if (message.data.type === "samples" && message.data.samples) {
                const now = performance.now();
                if (now - lastLevelUpdate >= 100) {
                    let sum = 0;
                    for (const sample of message.data.samples) sum += sample * sample;
                    options.onLevel?.(Math.min(1, Math.sqrt(sum / Math.max(1, message.data.samples.length)) * 4));
                    lastLevelUpdate = now;
                }
                appendSamples(message.data.samples);
            }
            if (message.data.type === "flushed") finalReceived?.();
        };
        source.connect(processor);
        processor.connect(muteOutput);
        muteOutput.connect(audioContext.destination);
        await audioContext.resume();
    };

    const ready = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("Timed out starting the transcription session")), 15_000);
        socket.once("session:ready", (payload) => {
            const parsed = SessionReadySchema.safeParse(payload);
            if (!parsed.success) { clearTimeout(timeout); reject(new Error("Invalid transcription session response")); return; }
            clearTimeout(timeout);
            void startCapture().then(resolve).catch(reject);
            options.onConnectionStatus?.("connected");
        });
        socket.once("connect_error", (error) => { clearTimeout(timeout); reject(error); });
        socket.on("session:resumed", (payload) => {
            const parsed = SessionResumedSchema.safeParse(payload);
            if (!parsed.success) return;
            lastAck = Math.max(lastAck, parsed.data.lastSeq);
            options.onConnectionStatus?.("connected");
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
        socket.on("transcription:error", (payload) => {
            const parsed = TranscriptionErrorSchema.safeParse(payload);
            if (parsed.success) {
                if (parsed.data.code === "UNAUTHORIZED") options.onAuthExpired?.();
                reportError(new Error(parsed.data.message));
            }
        });
        socket.on("transcription:warning", (payload) => {
            const parsed = TranscriptionWarningSchema.safeParse(payload);
            if (parsed.success) options.onWarning?.(parsed.data.message);
        });
        socket.on("session:reconnecting", (payload) => {
            if (SessionReconnectingSchema.safeParse(payload).success) options.onConnectionStatus?.("reconnecting");
        });
        socket.on("session:upstream-ready", (payload) => {
            if (SessionUpstreamReadySchema.safeParse(payload).success) options.onConnectionStatus?.("connected");
        });
        socket.on("connect_error", (error) => {
            options.onConnectionStatus?.("reconnecting");
            if (/auth|token|unauthor/iu.test(error.message)) options.onAuthExpired?.();
        });
        socket.on("connect", () => {
            options.onConnectionStatus?.(captureStarted ? "reconnecting" : "connecting");
            if (captureStarted) socket.emit("session:resume", { sessionId: options.sessionId, lastSeq: lastAck });
            else socket.emit("session:start", {
                sessionId: options.sessionId,
                ...(options.languageCodes?.length ? { languageCodes: options.languageCodes } : {}),
                ...(options.keyterms?.length ? { keyterms: options.keyterms } : {}),
            });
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
        dispose() {
            if (stopped) return;
            stopped = true;
            socket.disconnect();
            processor?.disconnect();
            muteOutput?.disconnect();
            source?.disconnect();
            media.getTracks().forEach((track) => track.stop());
            if (audioContext.state !== "closed") void audioContext.close();
        },
        async switchInputDevice(deviceId) {
            if (stopped) throw new Error("The microphone session has ended.");
            const replacement = await getMicrophone(deviceId);
            const previous = media;
            try {
                source?.disconnect();
                media = replacement;
                options.onMediaStream?.(replacement);
                source = audioContext.createMediaStreamSource(replacement);
                if (processor) source.connect(processor);
                previous.getTracks().forEach((track) => track.stop());
            } catch (error) {
                replacement.getTracks().forEach((track) => track.stop());
                media = previous;
                throw error;
            }
        },
        async stop() {
            if (stopped || stopping) return;
            stopping = true;
            if (processor) {
                await new Promise<void>((resolve) => {
                    const timeout = setTimeout(resolve, 250);
                    finalReceived = () => { clearTimeout(timeout); resolve(); };
                    processor?.port.postMessage({ type: "flush" });
                });
            }
            stopped = true;
            processor?.disconnect();
            muteOutput?.disconnect();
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
