import { randomUUID } from "node:crypto";
import { z } from "zod";
import { AppError, NotFoundError } from "@/types/lib/errors";
import { getEnv } from "@/config/env.config";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import { TranscriptSegmentSchema } from "@/types/events";
import { BATCH_SPEECH_MODELS } from "@/config/transcriptionCapabilities.config";

const ASSEMBLYAI_API = "https://api.assemblyai.com/v2";
const BatchUploadSchema = z.object({ upload_url: z.string().url() });
const SubmitSchema = z.object({ id: z.string().min(1), status: z.enum(["queued", "processing", "completed", "error"]) }).passthrough();
const WordSchema = z.object({ text: z.string(), start: z.number().nullable().optional(), end: z.number().nullable().optional(), confidence: z.number().min(0).max(1).nullable().optional() }).passthrough();
const ProviderTranscriptSchema = z.object({
    id: z.string(),
    status: z.enum(["queued", "processing", "completed", "error"]),
    text: z.string().nullable().optional(),
    error: z.string().nullable().optional(),
    language_code: z.string().nullable().optional(),
    words: z.array(WordSchema).nullable().optional(),
}).passthrough();

export const BatchTranscriptSchema = z.object({
    text: z.string(),
    segments: z.array(TranscriptSegmentSchema),
    language: z.string().optional(),
    detectedLanguages: z.array(z.string()),
    quality: z.enum(["good", "low"]),
});
export type BatchTranscript = z.infer<typeof BatchTranscriptSchema>;

function apiHeaders(apiKey: string): HeadersInit {
    return { authorization: apiKey, "content-type": "application/json" };
}

async function providerError(response: Response, context: string): Promise<AppError> {
    const payload = await response.json().catch(() => null) as { error?: unknown; message?: unknown } | null;
    const detail = typeof payload?.error === "string" ? payload.error : typeof payload?.message === "string" ? payload.message : "Request was rejected";
    return new AppError("TRANSCRIPTION_PROVIDER_ERROR", `${context}: ${detail}`, 502);
}

export async function submitBatchTranscription(input: {
    userId: string;
    file: File;
    languageCodes: string[];
    keyterms: string[];
    languageDetection: boolean;
}) {
    const env = getEnv();
    if (!env.ASSEMBLYAI_API_KEY) throw new AppError("TRANSCRIPTION_NOT_CONFIGURED", "Transcription is not configured on this server.", 503);

    const uploadResponse = await fetch(`${ASSEMBLYAI_API}/upload`, {
        method: "POST",
        headers: { authorization: env.ASSEMBLYAI_API_KEY, "content-type": "application/octet-stream" },
        body: new Blob([await input.file.arrayBuffer()], { type: input.file.type || "application/octet-stream" }),
        signal: AbortSignal.timeout(120_000),
    });
    if (!uploadResponse.ok) throw await providerError(uploadResponse, "Audio upload failed");
    const upload = BatchUploadSchema.safeParse(await uploadResponse.json());
    if (!upload.success) throw new AppError("TRANSCRIPTION_PROVIDER_ERROR", "AssemblyAI returned an invalid upload response.", 502);

    const transcriptRequest: Record<string, unknown> = {
        audio_url: upload.data.upload_url,
        speech_models: BATCH_SPEECH_MODELS,
        language_detection: input.languageDetection,
        ...(input.languageDetection && input.languageCodes.length ? { language_detection_options: { expected_languages: input.languageCodes } } : {}),
        ...(input.keyterms.length ? { keyterms_prompt: input.keyterms } : {}),
    };
    const submittedResponse = await fetch(`${ASSEMBLYAI_API}/transcript`, {
        method: "POST",
        headers: apiHeaders(env.ASSEMBLYAI_API_KEY),
        body: JSON.stringify(transcriptRequest),
        signal: AbortSignal.timeout(30_000),
    });
    if (!submittedResponse.ok) throw await providerError(submittedResponse, "Transcription job submission failed");
    const submitted = SubmitSchema.safeParse(await submittedResponse.json());
    if (!submitted.success) throw new AppError("TRANSCRIPTION_PROVIDER_ERROR", "AssemblyAI returned an invalid job response.", 502);

    const jobId = randomUUID();
    const now = new Date();
    await (await getMongoDb()).collection("transcriptionJobs").insertOne({
        userId: input.userId,
        jobId,
        providerTranscriptId: submitted.data.id,
        status: submitted.data.status === "error" ? "failed" : submitted.data.status,
        createdAt: now,
        updatedAt: now,
    });
    return { jobId, status: submitted.data.status === "error" ? "failed" : submitted.data.status };
}

export async function getBatchTranscription(userId: string, jobId: string) {
    const db = await getMongoDb();
    const jobs = db.collection("transcriptionJobs");
    const job = await jobs.findOne({ userId, jobId });
    if (!job) throw new NotFoundError("Transcription job not found");
    if (job.status === "completed" && job.transcript) {
        return { jobId, status: "completed" as const, transcript: BatchTranscriptSchema.parse(job.transcript) };
    }
    if (job.status === "failed") return { jobId, status: "failed" as const };

    const env = getEnv();
    if (!env.ASSEMBLYAI_API_KEY) throw new AppError("TRANSCRIPTION_NOT_CONFIGURED", "Transcription is not configured on this server.", 503);
    const response = await fetch(`${ASSEMBLYAI_API}/transcript/${encodeURIComponent(String(job.providerTranscriptId))}`, {
        headers: { authorization: env.ASSEMBLYAI_API_KEY },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw await providerError(response, "Transcription status check failed");
    const parsed = ProviderTranscriptSchema.safeParse(await response.json());
    if (!parsed.success) throw new AppError("TRANSCRIPTION_PROVIDER_ERROR", "AssemblyAI returned an invalid transcript response.", 502);

    if (parsed.data.status === "error") {
        await jobs.updateOne({ _id: job._id, userId }, { $set: { status: "failed", providerError: parsed.data.error ?? "Transcription failed", updatedAt: new Date() } });
        return { jobId, status: "failed" as const };
    }
    if (parsed.data.status !== "completed") {
        await jobs.updateOne({ _id: job._id, userId }, { $set: { status: parsed.data.status, updatedAt: new Date() } });
        return { jobId, status: parsed.data.status };
    }

    const segments = (parsed.data.words ?? []).flatMap((word) => word.start == null || word.end == null ? [] : [{
        text: word.text,
        startMs: word.start,
        endMs: word.end,
        ...(typeof word.confidence === "number" ? { confidence: word.confidence } : {}),
    }]);
    const confidences = segments.flatMap((segment) => segment.confidence === undefined ? [] : [segment.confidence]);
    const text = parsed.data.text ?? "";
    const language = parsed.data.language_code ?? undefined;
    const transcript = BatchTranscriptSchema.parse({
        text,
        segments,
        ...(language ? { language } : {}),
        detectedLanguages: language ? [language] : [],
        quality: text.trim().length > 0 && (!confidences.length || confidences.reduce((sum, value) => sum + value, 0) / confidences.length >= 0.6) ? "good" : "low",
    });
    await jobs.updateOne({ _id: job._id, userId }, { $set: { status: "completed", transcript, updatedAt: new Date() } });
    return { jobId, status: "completed" as const, transcript };
}
