import { AppError } from "@/app/types/lib/errors";

export const featureEnvVars = {
    gemini: ["GEMINI_API_KEY"],
    clerk: ["NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY"],
    mongodb: ["MONGODB_URI"],
    redisIrisMemory: ["REDIS_IRIS_AGENT_MEMORY_URL", "REDIS_IRIS_AGENT_MEMORY_TOKEN", "REDIS_IRIS_AGENT_MEMORY_STORE_ID"],
    redisIrisLangCache: ["REDIS_IRIS_LANGCACHE_URL", "REDIS_IRIS_LANGCACHE_TOKEN", "REDIS_IRIS_LANGCACHE_CACHE_ID"],
    assemblyai: ["ASSEMBLYAI_API_KEY"],
    tavily: ["TAVILY_API_KEY"],
    googleCalendar: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
} as const;

export type Feature = keyof typeof featureEnvVars;
const featureLabel: Record<Feature, string> = {
    gemini: "Google API key",
    clerk: "Authentication key",
    mongodb: "MongoDB URI",
    redisIrisMemory: "Redis Iris key",
    redisIrisLangCache: "Redis Iris key",
    assemblyai: "AssemblyAI key",
    tavily: "Tavily API key",
    googleCalendar: "Google Calendar credentials",
};
function configuredValue(value: unknown): boolean {
    if (typeof value !== "string" || !value.trim()) return false;
    return !/^(?:your_.+_here|changeme|xxx|<[^>]+>)$/iu.test(value.trim());
}

export function isConfigured(feature: Feature): boolean {
    return featureEnvVars[feature].every((name) => configuredValue(process.env[name]));
}

export function missingEnvVars(feature: Feature): string[] {
    return featureEnvVars[feature].filter((name) => !configuredValue(process.env[name]));
}

export function assertConfigured(feature: Feature): void {
    const envVars = missingEnvVars(feature);
    if (envVars.length) {
        throw new AppError("KEY_NOT_SET", `${featureLabel[feature]} not set.`, 503, { feature, envVars });
    }
}

export function featureStatus() {
    return Object.fromEntries(Object.entries(featureEnvVars).map(([feature, envVars]) => [feature, {
        configured: isConfigured(feature as Feature),
        envVars: [...envVars],
    }])) as unknown as Record<Feature, { configured: boolean; envVars: readonly string[] }>;
}
