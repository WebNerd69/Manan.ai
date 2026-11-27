import { EventEmitter } from "node:events";
import { WebSocket, type RawData } from "ws";
import { z } from "zod";
import { getEnv } from "@/app/config/env.config";

const AssemblyTurnSchema = z
    .object({
        type: z.literal("Turn"),
        transcript: z.string(),
        end_of_turn: z.boolean(),
        turn_order: z.number().int().nonnegative(),
        words: z
            .array(
                z.object({
                    text: z.string(),
                    confidence: z.number().min(0).max(1),
                    start: z.number().optional(),
                    end: z.number().optional(),
                    word_is_final: z.boolean().optional(),
                }),
            )
            .default([]),
    })
    .passthrough();

const AssemblyMessageTypeSchema = z.object({ type: z.string() }).passthrough();

export type AssemblyTurn = z.infer<typeof AssemblyTurnSchema>;

export class AssemblyAiRealtimeSession {
    private readonly socket: WebSocket;
    private readonly events = new EventEmitter();
    private opened = false;
    private intentionalStop = false;

    constructor(
        private readonly onTurn: (turn: AssemblyTurn) => void,
        private readonly onError: (message: string) => void,
        options: { languageCodes?: string[]; keyterms?: string[]; onClosed?: () => void } = {},
    ) {
        const env = getEnv();
        if (!env.ASSEMBLYAI_API_KEY)
            throw new Error("Missing required environment variable ASSEMBLYAI_API_KEY");
        const params = new URLSearchParams({
            sample_rate: "16000",
            encoding: "pcm_s16le",
            speech_model: env.ASSEMBLYAI_STREAMING_MODEL,
            ...(options.languageCodes?.length ? { language_codes: JSON.stringify(options.languageCodes) } : {}),
            ...(options.keyterms?.length ? { keyterms_prompt: JSON.stringify(options.keyterms) } : {}),
        });
        this.socket = new WebSocket(
            `wss://streaming.assemblyai.com/v3/ws?${params.toString()}`,
            {
                headers: { Authorization: env.ASSEMBLYAI_API_KEY },
            },
        );
        this.socket.on("open", () => {
            this.opened = true;
            this.events.emit("open");
        });
        this.socket.on("message", (raw: RawData) => this.handleMessage(raw));
        this.socket.on("error", (error: Error) => {
            this.onError(error.message);
            this.events.emit("failed", error);
        });
        this.socket.on("close", () => {
            this.opened = false;
            this.events.emit("close");
            if (!this.intentionalStop) options.onClosed?.();
        });
    }

    get isOpen(): boolean {
        return this.opened && this.socket.readyState === WebSocket.OPEN;
    }

    async connect(timeoutMs = 10_000): Promise<void> {
        if (this.isOpen) return;
        await new Promise<void>((resolve, reject) => {
            const timeout = setTimeout(
                () => reject(new Error("AssemblyAI connection timed out")),
                timeoutMs,
            );
            this.events.once("open", () => {
                clearTimeout(timeout);
                resolve();
            });
            this.events.once("failed", (error: Error) => {
                clearTimeout(timeout);
                reject(error);
            });
            this.events.once("close", () => {
                clearTimeout(timeout);
                reject(new Error("AssemblyAI closed before connecting"));
            });
        });
    }

    sendAudio(chunk: Uint8Array): void {
        if (!this.isOpen)
            throw new Error("AssemblyAI transcription session is not connected");
        this.socket.send(Buffer.from(chunk));
    }

    async stop(timeoutMs = 5_000): Promise<void> {
        this.intentionalStop = true;
        if (this.socket.readyState === WebSocket.OPEN) {
            await new Promise<void>((resolve) => {
                const timeout = setTimeout(() => {
                    this.socket.close();
                    resolve();
                }, timeoutMs);
                this.events.once("close", () => {
                    clearTimeout(timeout);
                    resolve();
                });
                this.socket.send(JSON.stringify({ type: "Terminate" }));
                this.socket.close();
            });
        } else if (this.socket.readyState === WebSocket.CONNECTING) {
            this.socket.close();
        }
        this.opened = false;
    }

    private handleMessage(raw: RawData): void {
        let value: unknown;
        try {
            value = JSON.parse(raw.toString());
        } catch {
            this.onError("AssemblyAI returned a malformed message");
            return;
        }
        const type = AssemblyMessageTypeSchema.safeParse(value);
        if (!type.success) {
            this.onError("AssemblyAI returned an invalid message");
            return;
        }
        if (type.data.type === "Turn") {
            const turn = AssemblyTurnSchema.safeParse(value);
            if (turn.success) this.onTurn(turn.data);
            else this.onError("AssemblyAI returned an invalid transcript turn");
        } else if (type.data.type === "Error") {
            const details = z
                .object({ error: z.string().optional(), message: z.string().optional() })
                .passthrough()
                .safeParse(value);
            this.onError(
                details.success
                    ? (details.data.error ??
                          details.data.message ??
                          "AssemblyAI streaming error")
                    : "AssemblyAI streaming error",
            );
        }
    }
}

export function createAssemblyAiSession(
    onTurn: (turn: AssemblyTurn) => void,
    onError: (message: string) => void,
    options: { languageCodes?: string[]; keyterms?: string[]; onClosed?: () => void } = {},
): AssemblyAiRealtimeSession {
    return new AssemblyAiRealtimeSession(onTurn, onError, options);
}
