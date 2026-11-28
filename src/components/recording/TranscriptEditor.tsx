"use client";

import type { TranscriptSegment } from "@src/types/client";
import { Textarea } from "@src/components/ui/textarea";

const LOW_CONFIDENCE_THRESHOLD = 0.6;
export function TranscriptEditor({ text, segments, language, onChange }: { text: string; segments: TranscriptSegment[]; language?: string; onChange: (value: string) => void }) {
  const hasConfidence = segments.some((segment) => segment.confidence !== undefined);
  return <div>
    {hasConfidence && <div aria-label="Transcript words with confidence highlighting" className="mb-3 rounded-md border bg-background p-3 text-sm leading-7" lang={language ?? "en"}>
      {segments.map((segment, index) => segment.confidence !== undefined && segment.confidence < LOW_CONFIDENCE_THRESHOLD
        ? <mark key={`${segment.startMs}-${index}`} title={`Low confidence · ${Math.round(segment.confidence * 100)}%`} className="rounded-sm bg-amber-200 px-0.5 text-amber-950 decoration-amber-500 dark:bg-amber-900 dark:text-amber-50">{segment.text} </mark>
        : <span key={`${segment.startMs}-${index}`}>{segment.text} </span>)}
    </div>}
    <Textarea id="transcript" aria-label="Transcript" value={text} onChange={(event) => onChange(event.target.value)} rows={10} lang={language ?? "en"} className="resize-y text-sm leading-7" placeholder="Your transcript will appear here…" aria-live="polite" />
  </div>;
}
