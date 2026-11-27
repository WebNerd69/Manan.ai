"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { LoaderCircle, Mic, Square } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { TranscriptSegmentSchema } from "@/app/types/events";
import { startMicrophoneListener, type MicrophoneListener } from "@/agents/listener/microphoneListener";
import { apiRequest } from "@src/lib/apiClient";
import { useCapabilities } from "@src/hooks/useCapabilities";
import { useBatchTranscription } from "@src/hooks/useBatchTranscription";
import { PageHeader } from "@src/components/layout/PageHeader";
import { Button } from "@src/components/ui/button";
import { Card, CardContent } from "@src/components/ui/card";

const CreatedSchema = z.object({ _id: z.unknown().optional(), id: z.string().optional() }).passthrough();
const RunSchema = z.object({ runId: z.string().optional(), status: z.string().optional() }).passthrough();
type TranscriptSegment = z.infer<typeof TranscriptSegmentSchema>;
const LANGUAGE_NAMES: Record<string, string> = {
  en: "English", en_au: "English (Australia)", en_uk: "English (UK)", en_us: "English (US)", hi: "Hindi", bn: "Bengali", es: "Spanish", fr: "French", de: "German", it: "Italian", pt: "Portuguese", ar: "Arabic", ja: "Japanese", zh: "Chinese", ur: "Urdu", ta: "Tamil", te: "Telugu", mr: "Marathi", pa: "Punjabi", gu: "Gujarati", ko: "Korean", nl: "Dutch", ru: "Russian", tr: "Turkish", vi: "Vietnamese",
};
function languageName(code: string) { return LANGUAGE_NAMES[code] ?? code.toUpperCase(); }
function wordsIn(text: string) { return text.trim().split(/\s+/u).filter(Boolean).length; }

export function Recorder() {
  const { getToken } = useAuth();
  const router = useRouter();
  const capabilities = useCapabilities();
  const batch = useBatchTranscription();
  const [listener, setListener] = useState<MicrophoneListener>();
  const listenerRef = useRef<MicrophoneListener | undefined>(undefined);
  const mediaRecorderRef = useRef<MediaRecorder | undefined>(undefined);
  const mediaStreamRef = useRef<MediaStream | undefined>(undefined);
  const audioPartsRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number | undefined>(undefined);
  const timerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const [recording, setRecording] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<"connecting" | "connected" | "reconnecting">("connecting");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [text, setText] = useState("");
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [detectedLanguage, setDetectedLanguage] = useState<string>();
  const [recordedAudio, setRecordedAudio] = useState<Blob>();
  const [busy, setBusy] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [consent, setConsent] = useState(false);
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>([]);
  const [keytermsText, setKeytermsText] = useState("");

  useEffect(() => {
    setConsent(sessionStorage.getItem("manan-consent-shown") === "1");
    const draft = sessionStorage.getItem("manan-transcript-draft");
    if (draft) setText(draft);
  }, []);

  useEffect(() => {
    if (!recording) return;
    timerRef.current = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - (startedAtRef.current ?? Date.now())) / 1000));
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [recording]);

  useEffect(() => () => {
    void listenerRef.current?.stop();
    mediaRecorderRef.current?.stop();
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    batch.cancel();
  }, [batch.cancel]);

  const availableLanguages = useMemo(() => {
    const live = capabilities.data?.streamingLanguages ?? [];
    const all = new Set([...live, ...(capabilities.data?.batchLanguages ?? [])]);
    return [...all].sort((left, right) => languageName(left).localeCompare(languageName(right)));
  }, [capabilities.data]);
  const needsBatch = selectedLanguages.some((code) => !capabilities.data?.streamingLanguages.includes(code));
  const missingLiveLanguages = selectedLanguages.filter((code) => !capabilities.data?.streamingLanguages.includes(code));
  const rawKeyterms = keytermsText.split(/[,;\n]/u).map((term) => term.trim()).filter(Boolean);
  const maxKeytermLength = capabilities.data?.maxKeytermLength ?? 50;
  const keyterms = rawKeyterms.filter((term) => term.length <= maxKeytermLength).slice(0, capabilities.data?.maxKeyterms ?? 100);
  const enoughWords = wordsIn(text) >= (capabilities.data?.minWords ?? 30);

  const setLiveText = useCallback((value: string, nextSegments: TranscriptSegment[]) => {
    setText(value);
    setSegments(nextSegments);
    sessionStorage.setItem("manan-transcript-draft", value);
  }, []);

  const startBatchCapture = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("This browser does not support local audio recording.");
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    mediaStreamRef.current = stream;
    audioPartsRef.current = [];
    setRecordedAudio(undefined);
    const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
    const mimeType = candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate));
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    mediaRecorderRef.current = recorder;
    recorder.ondataavailable = (event) => { if (event.data.size > 0) audioPartsRef.current.push(event.data); };
    recorder.onerror = () => toast.error("The browser could not record audio.");
    recorder.onstop = () => {
      const blob = new Blob(audioPartsRef.current, { type: recorder.mimeType || "audio/webm" });
      setRecordedAudio(blob.size > 0 ? blob : undefined);
      stream.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = undefined;
      setRecording(false);
    };
    recorder.start(1000);
    startedAtRef.current = Date.now();
    setElapsedSeconds(0);
    setConnectionStatus("connected");
    setRecording(true);
  }, []);

  const start = useCallback(async () => {
    try {
      if (needsBatch) {
        await startBatchCapture();
        return;
      }
      const token = await getToken();
      if (!token) throw new Error("Your sign-in session expired.");
      const mic = await startMicrophoneListener({
        serverUrl: window.location.origin,
        clerkToken: token,
        getToken,
        sessionId: crypto.randomUUID(),
        ...(selectedLanguages.length ? { languageCodes: selectedLanguages } : {}),
        ...(keyterms.length ? { keyterms } : {}),
        onConnectionStatus: setConnectionStatus,
        onWarning: (message) => toast.info(message),
        onPartial: (event) => setLiveText(event.text, event.segments),
        onFinal: (event) => {
          setLiveText(event.text, event.segments);
          setDetectedLanguage(event.language);
        },
        onError: (error) => toast.error(error.message),
      });
      listenerRef.current = mic;
      setListener(mic);
      startedAtRef.current = Date.now();
      setElapsedSeconds(0);
      setRecording(true);
    } catch (error) {
      if (!needsBatch) {
        toast.info("Live captions are unavailable. Recording locally for transcription after you stop.");
        try { await startBatchCapture(); return; }
        catch (fallbackError) { error = fallbackError; }
      }
      toast.error(error instanceof Error ? error.message : "Microphone could not start.");
    }
  }, [getToken, keyterms, needsBatch, selectedLanguages, setLiveText, startBatchCapture]);

  async function stop() {
    if (listenerRef.current) {
      const active = listenerRef.current;
      listenerRef.current = undefined;
      setListener(undefined);
      await active.stop();
      setRecording(false);
      return;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }

  async function transcribeRecordedAudio() {
    if (!recordedAudio) return;
    setTranscribing(true);
    try {
      const result = await batch.transcribe({
        audio: recordedAudio,
        fileName: `manan-recording-${Date.now()}.webm`,
        languageCodes: selectedLanguages,
        keyterms,
      });
      setLiveText(result.text, result.segments);
      setDetectedLanguage(result.language);
      if (result.quality === "low") toast.warning("Some words may need review. Check the transcript before processing.");
      setRecordedAudio(undefined);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) toast.error(error instanceof Error ? error.message : "Transcription failed.");
    } finally {
      setTranscribing(false);
    }
  }

  async function process() {
    setBusy(true);
    try {
      const conversation = await apiRequest("/api/conversations", CreatedSchema, {
        method: "POST",
        body: JSON.stringify({
          text,
          segments,
          ...(detectedLanguage ? { language: detectedLanguage } : {}),
          outputLanguage: "English",
          userTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      const oid = z.object({ $oid: z.string() }).safeParse(conversation._id);
      const rawId = conversation.id ?? (typeof conversation._id === "string" ? conversation._id : oid.success ? oid.data.$oid : "");
      if (!rawId) throw new Error("Conversation was created without an ID.");
      await apiRequest("/api/conversations/" + encodeURIComponent(rawId) + "/run", RunSchema, { method: "POST", body: JSON.stringify({}) });
      sessionStorage.removeItem("manan-transcript-draft");
      router.push("/conversations/" + encodeURIComponent(rawId));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Processing could not start.");
    } finally { setBusy(false); }
  }

  const canStart = !capabilities.isPending && !recording && !busy && !transcribing;
  const modeNotice = needsBatch ? `Live captions aren’t available for ${missingLiveLanguages.map(languageName).join(", ")}. We’ll transcribe after you stop.` : "Live captions are available for your selected languages.";
  const timer = `${Math.floor(elapsedSeconds / 60).toString().padStart(2, "0")}:${(elapsedSeconds % 60).toString().padStart(2, "0")}`;

  return <div className="mx-auto max-w-3xl p-5 py-8 sm:p-8">
    <PageHeader title="Record a conversation" description="Speak naturally. Review your transcript before processing." />
    {!consent && <div className="mb-5 rounded-lg border bg-muted/40 p-4"><p className="mb-3 text-sm">Tell everyone they’re being recorded.</p><Button variant="outline" onClick={() => { sessionStorage.setItem("manan-consent-shown", "1"); setConsent(true); }}>I understand</Button></div>}
    <Card><CardContent className="p-5 sm:p-7">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">{recording ? `Recording · ${timer}` : recordedAudio ? `Recording ready · ${timer}` : "Ready when you are"}</span>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">{recording && <span className="rounded-full border px-2 py-1">{needsBatch ? "Recording on device" : connectionStatus === "reconnecting" ? "Reconnecting…" : connectionStatus === "connected" ? "Connected" : "Connecting…"}</span>}{capabilities.isPending ? "Checking transcription support…" : capabilities.data?.streamingModel ?? "Live captions"}</span>
      </div>

      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium">Spoken languages <span className="font-normal text-muted-foreground">(Auto by default)</span>
          <select multiple value={selectedLanguages} onChange={(event) => { const selected = [...event.currentTarget.selectedOptions].map((option) => option.value); if (selected.length > 12) toast.error("Choose up to 12 spoken languages."); else setSelectedLanguages(selected); }} disabled={recording || capabilities.isPending} className="mt-2 min-h-28 w-full rounded-lg border bg-background p-2 text-sm" aria-label="Spoken languages">
            {availableLanguages.map((code) => <option key={code} value={code}>{languageName(code)}{capabilities.data?.streamingLanguages.includes(code) ? " · Live" : " · After recording"}</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-muted-foreground">Use Ctrl/Command to choose more than one.</span>
        </label>
        <label className="text-sm font-medium">Words to recognise <span className="font-normal text-muted-foreground">(optional)</span>
          <textarea value={keytermsText} onChange={(event) => setKeytermsText(event.target.value)} disabled={recording || !capabilities.data?.keyterms} rows={4} maxLength={5000} className="mt-2 w-full rounded-lg border bg-background p-3 text-sm" placeholder="Names, medicines, or subject terms" />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">{keyterms.length}/{capabilities.data?.maxKeyterms ?? 100} terms · max {maxKeytermLength} characters each</span>
          {rawKeyterms.some((term) => term.length > maxKeytermLength) && <span className="mt-1 block text-xs text-destructive">Remove terms longer than {maxKeytermLength} characters.</span>}
        </label>
      </div>
      <p className="mb-5 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground" aria-live="polite">{modeNotice}</p>

      <div className="flex justify-center py-5">{recording
        ? <Button variant="destructive" size="icon" className="size-16 rounded-full" onClick={() => void stop()} aria-label="Stop recording"><Square className="size-5" /></Button>
        : <Button size="icon" className="size-16 rounded-full" onClick={() => void start()} disabled={!canStart || !consent} aria-label="Start recording"><Mic className="size-6" /></Button>}
      </div>
      {!consent && <p className="mb-4 text-center text-xs text-muted-foreground">Confirm the recording notice to enable your microphone.</p>}
      {recording && <p className="mb-4 text-center text-sm text-muted-foreground">Tap stop when you’re done.</p>}

      {recordedAudio && <div className="mb-5 rounded-lg border p-4"><p className="mb-3 text-sm">Audio is held in memory until you leave this page.</p><Button onClick={() => void transcribeRecordedAudio()} disabled={transcribing}>{transcribing && <LoaderCircle className="size-4 animate-spin" />}{transcribing ? `Transcribing · ${batch.status}` : "Transcribe recording"}</Button></div>}
      {batch.error && <p role="alert" className="mb-4 text-sm text-destructive">{batch.error}</p>}

      <label className="mb-2 block text-sm font-medium" htmlFor="transcript">Transcript</label>
      <textarea id="transcript" value={text} onChange={(event) => { setText(event.target.value); setSegments([]); sessionStorage.setItem("manan-transcript-draft", event.target.value); }} rows={10} lang={detectedLanguage ?? "en"} className="w-full resize-y rounded-lg border bg-background p-3 text-sm leading-7 outline-none focus:ring-2 focus:ring-ring" placeholder="Your transcript will appear here…" aria-live="polite" />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted-foreground">{wordsIn(text)} words · {segments.length} timed segments{detectedLanguage ? ` · ${languageName(detectedLanguage)}` : ""}</p><Button onClick={() => void process()} disabled={recording || busy || transcribing || Boolean(recordedAudio) || !enoughWords || !text.trim()}>{busy && <LoaderCircle className="size-4 animate-spin" />}{enoughWords ? "Process conversation" : `Capture at least ${capabilities.data?.minWords ?? 30} words`}</Button></div>
    </CardContent></Card>
  </div>;
}
