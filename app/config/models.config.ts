import { z } from "zod";

export const ModelTierSchema = z.enum(["smart", "fast"]);
export type ModelTier = z.infer<typeof ModelTierSchema>;

export const modelsConfig = {
  smart: process.env.GEMINI_MODEL_SMART ?? "gemini-3.5-flash-lite",
  fast: process.env.GEMINI_MODEL_FAST ?? "gemini-3.1-flash-lite",
} as const;
