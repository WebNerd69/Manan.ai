import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/services/http/response.service";
import { requireUser } from "@/setups/auth/clerk.setup";
import { submitBatchTranscription } from "@/services/transcription/assemblyaiBatch.service";
import { BATCH_LANGUAGE_CODES } from "@/config/transcriptionCapabilities.config";

export const runtime = "nodejs";
export const maxDuration = 300;

const HintListSchema = z.array(z.string().trim().min(1).max(50)).max(100);
const LanguageListSchema = z.array(z.string().trim().min(2).max(12)).max(12);
const MAX_AUDIO_BYTES = 250 * 1024 * 1024;
const ALLOWED_AUDIO_TYPES = ["audio/webm", "audio/ogg", "audio/wav", "audio/x-wav", "audio/mpeg", "audio/mp3", "audio/mp4", "audio/aac", "audio/flac"];

function parseList(value: FormDataEntryValue | null, schema: typeof HintListSchema | typeof LanguageListSchema, label: string): string[] {
    if (value === null || typeof value !== "string" || value.trim() === "") return [];
    let raw: unknown;
    try { raw = JSON.parse(value); }
    catch { throw new z.ZodError([{ code: "custom", path: [label], message: `${label} must be a JSON array` }]); }
    return schema.parse(raw);
}

export async function POST(request: Request) {
    try {
        const userId = await requireUser();
        const form = await request.formData();
        const audio = form.get("audio");
        if (!(audio instanceof File)) return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "An audio file is required." } }, { status: 400 });
        if (audio.size === 0) return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "The audio file is empty." } }, { status: 400 });
        if (audio.size > MAX_AUDIO_BYTES) return NextResponse.json({ error: { code: "AUDIO_TOO_LARGE", message: "Audio files must be 250 MB or smaller." } }, { status: 413 });
        const normalizedType = audio.type.split(";", 1)[0].trim().toLowerCase();
        if (normalizedType && !ALLOWED_AUDIO_TYPES.includes(normalizedType)) {
            return NextResponse.json({ error: { code: "UNSUPPORTED_AUDIO_TYPE", message: "Use a WebM, Ogg, WAV, MP3, MP4, AAC, or FLAC audio file." } }, { status: 415 });
        }
        const languageCodes = parseList(form.get("languageCodes"), LanguageListSchema, "languageCodes");
        if (languageCodes.some((code) => !BATCH_LANGUAGE_CODES.includes(code as (typeof BATCH_LANGUAGE_CODES)[number]))) {
            return NextResponse.json({ error: { code: "UNSUPPORTED_LANGUAGE", message: "One or more selected languages are not available for batch transcription." } }, { status: 400 });
        }
        const keyterms = parseList(form.get("keyterms"), HintListSchema, "keyterms");
        const result = await submitBatchTranscription({ userId, file: audio, languageCodes, keyterms, languageDetection: true });
        return NextResponse.json(result, { status: 202 });
    } catch (error) {
        return jsonError(error);
    }
}
