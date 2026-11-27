"use client";

import { useCallback, useRef, useState } from "react";
import { z } from "zod";
import { TranscriptSegmentSchema } from "@/app/types/events";
import { apiRequest } from "@src/lib/apiClient";

const SubmitSchema = z.object({ jobId: z.string().uuid(), status: z.string() });
const TranscriptSchema = z.object({
  text: z.string(),
  segments: z.array(TranscriptSegmentSchema),
  language: z.string().optional(),
  detectedLanguages: z.array(z.string()),
  quality: z.enum(["good", "low"]),
});
const JobSchema = z.discriminatedUnion("status", [
  z.object({ jobId: z.string(), status: z.literal("queued") }),
  z.object({ jobId: z.string(), status: z.literal("processing") }),
  z.object({ jobId: z.string(), status: z.literal("failed") }),
  z.object({ jobId: z.string(), status: z.literal("completed"), transcript: TranscriptSchema }),
]);

export type BatchJobState = "idle" | "uploading" | "queued" | "processing" | "completed" | "failed";
const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  const onAbort = () => { clearTimeout(timeout); reject(new DOMException("Aborted", "AbortError")); };
  const timeout = setTimeout(() => { signal.removeEventListener("abort", onAbort); resolve(); }, ms);
  signal.addEventListener("abort", onAbort, { once: true });
});

export function useBatchTranscription() {
  const [status, setStatus] = useState<BatchJobState>("idle");
  const [jobId, setJobId] = useState<string>();
  const [error, setError] = useState<string>();
  const controllerRef = useRef<AbortController | undefined>(undefined);

  const cancel = useCallback(() => controllerRef.current?.abort(), []);
  const transcribe = useCallback(async (input: { audio: Blob; fileName: string; languageCodes: string[]; keyterms: string[] }) => {
    cancel();
    const controller = new AbortController();
    controllerRef.current = controller;
    setError(undefined);
    setStatus("uploading");
    try {
      const form = new FormData();
      form.append("audio", input.audio, input.fileName);
      form.append("languageCodes", JSON.stringify(input.languageCodes));
      form.append("keyterms", JSON.stringify(input.keyterms));
      const submitted = await apiRequest("/api/transcription/batch", SubmitSchema, { method: "POST", body: form, signal: controller.signal });
      setJobId(submitted.jobId);
      sessionStorage.setItem("manan-transcription-job", submitted.jobId);
      let intervalMs = 2_000;
      for (let attempt = 0; attempt < 1_800; attempt += 1) {
        await wait(intervalMs, controller.signal);
        const result = JobSchema.parse(await apiRequest(`/api/transcription/batch/${encodeURIComponent(submitted.jobId)}`, JobSchema, { signal: controller.signal }));
        setStatus(result.status);
        if (result.status === "completed") {
          sessionStorage.removeItem("manan-transcription-job");
          return result.transcript;
        }
        if (result.status === "failed") throw new Error("Audio transcription failed. Please try again.");
        if (attempt > 0 && attempt % 15 === 0) intervalMs = Math.min(intervalMs + 500, 5_000);
      }
      throw new Error("Transcription is taking longer than expected. You can return to this job later.");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Audio transcription failed.";
      setError(message);
      if (message !== "Aborted") setStatus("failed");
      throw cause;
    }
  }, [cancel]);

  return { transcribe, cancel, status, jobId, error };
}
