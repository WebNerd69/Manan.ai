import { NextResponse } from "next/server";
import { getEnv } from "@/app/config/env.config";
import { requireUser } from "@/app/setups/auth/clerk.setup";
import { jsonError } from "@/app/services/http/response.service";
import { BATCH_LANGUAGE_CODES, BATCH_SPEECH_MODELS, STREAMING_LANGUAGE_CODES } from "@/config/transcriptionCapabilities.config";

const BASIC_STREAMING_LANGUAGES = ["en", "es", "de", "fr", "pt", "it"] as const;

export async function GET() {
  try {
    await requireUser();
    const env = getEnv();
    const proStreamingModel = /3[-.]7|pro|realtime-agent/iu.test(env.ASSEMBLYAI_STREAMING_MODEL);
    return NextResponse.json({
      streamingModel: env.ASSEMBLYAI_STREAMING_MODEL,
      streamingLanguages: proStreamingModel ? STREAMING_LANGUAGE_CODES : BASIC_STREAMING_LANGUAGES,
      codeSwitching: proStreamingModel,
      keyterms: proStreamingModel,
      maxKeyterms: proStreamingModel ? 100 : 0,
      maxKeytermLength: proStreamingModel ? 50 : 0,
      batchModels: BATCH_SPEECH_MODELS,
      batchLanguages: BATCH_LANGUAGE_CODES,
      batchLanguageDetection: true,
      minWords: env.MIN_TRANSCRIPT_WORDS,
    });
  } catch (error) {
    return jsonError(error);
  }
}
