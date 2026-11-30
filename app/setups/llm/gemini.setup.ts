import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import type { ModelTier } from "@/app/config/models.config";
import { getEnv } from "@/app/config/env.config";
import { logger } from "@/types/lib/logger";
import { withExponentialBackoff } from "@/types/lib/retry";
import { assertConfigured } from "@/app/config/features.config";

type ModelOptions = { temperature?: number; maxOutputTokens?: number };
type ModelCache = Partial<Record<ModelTier, ChatGoogleGenerativeAI>>;
declare global {
    var __mananGeminiModels: ModelCache | undefined;
}

function makeModel(tier: ModelTier, options: ModelOptions = {}): ChatGoogleGenerativeAI {
    const env = getEnv();
    assertConfigured("gemini");
    const apiKey = env.GEMINI_API_KEY;
    const model = tier === "smart" ? env.GEMINI_MODEL_SMART : env.GEMINI_MODEL_FAST;
    return new ChatGoogleGenerativeAI({ apiKey, model, ...options });
}

export function getModel(
    tier: ModelTier,
    options: ModelOptions = {},
): ChatGoogleGenerativeAI {
    if (Object.keys(options).length > 0) return makeModel(tier, options);
    globalThis.__mananGeminiModels ??= {};
    globalThis.__mananGeminiModels[tier] ??= makeModel(tier);
    return globalThis.__mananGeminiModels[tier]!;
}

function isTransientModelError(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error);
    return /429|500|502|503|504|rate.?limit|temporar/i.test(message);
}

export async function invokeModelWithFallback<T>(
    tier: ModelTier,
    invoke: (model: ChatGoogleGenerativeAI) => Promise<T>,
): Promise<T> {
    try {
        return await withExponentialBackoff(() => invoke(getModel(tier)), {
            attempts: 3,
            shouldRetry: isTransientModelError,
        });
    } catch (error) {
        if (tier !== "smart" || !isTransientModelError(error)) throw error;
        logger.warn(
            "Gemini smart tier failed repeatedly; using fast tier for this call",
            { tier },
        );
        return invoke(getModel("fast"));
    }
}
