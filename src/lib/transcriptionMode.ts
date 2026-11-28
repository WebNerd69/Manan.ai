export type TranscriptionMode = "live" | "batch";
export function selectTranscriptionMode(languageCodes: readonly string[], streamingLanguages: readonly string[]): TranscriptionMode {
  const live = new Set(streamingLanguages);
  return languageCodes.some((code) => !live.has(code)) ? "batch" : "live";
}
export function countTranscriptWords(text: string): number { return text.trim().split(/\s+/u).filter(Boolean).length; }
export function meetsTranscriptMinimum(text: string, minimum: number): boolean { return countTranscriptWords(text) >= minimum; }
