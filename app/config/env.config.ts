import { z } from "zod";

const optionalSecret = z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const normalized = value.trim();
    return !normalized || /^(?:your_.+_here|changeme|xxx|<[^>]+>)$/iu.test(normalized) ? "" : normalized;
}, z.string().optional().default(""));

const envSchema = z.object({
    GEMINI_API_KEY: optionalSecret,
    GEMINI_MODEL_SMART: z.string().optional().default("gemini-3.5-flash-lite"),
    GEMINI_MODEL_FAST: z.string().optional().default("gemini-3.1-flash-lite"),
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: optionalSecret,
    CLERK_SECRET_KEY: optionalSecret,
    CLERK_JWT_KEY: optionalSecret,
    NEXT_PUBLIC_CLERK_SIGN_IN_URL: z.string().optional().default("/sign-in"),
    NEXT_PUBLIC_CLERK_SIGN_UP_URL: z.string().optional().default("/sign-up"),
    NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL: z.string().optional().default("/dashboard"),
    NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL: z.string().optional().default("/dashboard"),
    MONGODB_URI: optionalSecret,
    MONGODB_DATABASE: z.string().optional().default("manan_ai"),
    REDIS_IRIS_AGENT_MEMORY_URL: optionalSecret,
    REDIS_IRIS_AGENT_MEMORY_TOKEN: optionalSecret,
    REDIS_IRIS_AGENT_MEMORY_STORE_ID: optionalSecret,
    REDIS_IRIS_LANGCACHE_URL: optionalSecret,
    REDIS_IRIS_LANGCACHE_TOKEN: optionalSecret,
    REDIS_IRIS_LANGCACHE_CACHE_ID: optionalSecret,
    ASSEMBLYAI_API_KEY: optionalSecret,
    ASSEMBLYAI_STREAMING_MODEL: z.string().optional().default("assemblyai-stt-3-7-realtime-agent"),
    GOOGLE_CLIENT_ID: optionalSecret,
    GOOGLE_CLIENT_SECRET: optionalSecret,
    GOOGLE_REDIRECT_URI: z.string().optional().default("http://localhost:3000/api/calendar/callback"),
    TOKEN_ENCRYPTION_KEY: optionalSecret,
    TAVILY_API_KEY: optionalSecret,
    MEDICAL_SOURCE_DOMAINS: z.string().optional().default("nhs.uk,medlineplus.gov,fda.gov,drugs.com,healthdirect.gov.au,bnf.nice.org.uk"),
    MAX_MEDICINES_RESEARCHED: z.coerce.number().int().min(0).max(20).default(8),
    RESEARCH_SEARCH_DEPTH: z.enum(["basic", "advanced", "fast", "ultra-fast"]).default("advanced"),
    RESEARCH_MAX_QUERIES: z.coerce.number().int().min(1).max(20).default(10),
    RESEARCH_MAX_PRODUCTS: z.coerce.number().int().min(1).max(10).default(6),
    RESEARCH_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(3),
    RESEARCH_MAX_SEARCH_CALLS: z.coerce.number().int().min(1).max(100).default(40),
    RESEARCH_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(25_000),
    MANAGER_MAX_RETRIES: z.coerce.number().int().min(0).max(10).default(2),
    CLASSIFIER_MIN_CONFIDENCE: z.coerce.number().min(0).max(1).default(0.6),
    MIN_TRANSCRIPT_WORDS: z.coerce.number().int().positive().default(30),
    PORT: z.coerce.number().int().positive().default(3000),
    ALLOWED_ORIGINS: optionalSecret,
});

export type Environment = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Environment {
    return envSchema.parse(source);
}

export function getEnv(): Environment {
    return parseEnv(process.env);
}

export function isSet(value: string | undefined | null): boolean {
    if (!value?.trim()) return false;
    return optionalSecret.parse(value).length > 0;
}

export function requireEnv<K extends keyof Environment>(key: K): NonNullable<Environment[K]> {
    const value = getEnv()[key];
    if (typeof value !== "string" || !value.length) throw new Error(`Missing required environment variable ${String(key)}`);
    return value as NonNullable<Environment[K]>;
}
