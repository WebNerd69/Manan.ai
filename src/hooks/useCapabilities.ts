"use client";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@src/lib/apiClient";
const schema = z.object({ streamingModel: z.string(), streamingLanguages: z.array(z.string()), codeSwitching: z.boolean(), keyterms: z.boolean(), maxKeyterms: z.number().int().nonnegative(), maxKeytermLength: z.number().int().nonnegative(), batchModels: z.array(z.string()), batchLanguages: z.array(z.string()), batchLanguageDetection: z.boolean(), minWords: z.number().int().positive() });
export function useCapabilities() { return useQuery({ queryKey: ["transcription-capabilities"], queryFn: () => apiRequest("/api/transcription/capabilities", schema), staleTime: 300_000, retry: false }); }
