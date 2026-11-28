"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { AlertTriangle, LoaderCircle, Mic, Square, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { startMicrophoneListener, type MicrophoneListener } from "@/agents/listener/microphoneListener";
import { ApiError, apiRequest } from "@src/lib/apiClient";
import { useCapabilities } from "@src/hooks/useCapabilities";
import { useBatchTranscription } from "@src/hooks/useBatchTranscription";
import { useSettings } from "@src/hooks/useSettings";
import { PageHeader } from "@src/components/layout/PageHeader";
import { Button } from "@src/components/ui/button";
import { Card, CardContent } from "@src/components/ui/card";
import { Textarea } from "@src/components/ui/textarea";
import { TranscriptEditor } from "@src/components/recording/TranscriptEditor";
import { countTranscriptWords, meetsTranscriptMinimum, selectTranscriptionMode } from "@src/lib/transcriptionMode";
import { languageName } from "@src/lib/languages";
import { TranscriptSegmentSchema, type TranscriptSegment } from "@src/types/client";

const CreatedSchema = z.object({ _id: z.unknown().optional(), id: z.string().optional() }).passthrough();
const RunSchema = z.object({ runId: z.string().optional(), status: z.string().optional() }).passthrough();
export function Recorder() {
  const { getToken } = useAuth();
  const router = useRouter();
  const capabilities = useCapabilities();
  const settings = useSettings();
  const batch = useBatchTranscription();
  const [listener, setListener] = useState<MicrophoneListener>();
  const listenerRef = useRef<MicrophoneListener | undefined>(undefined);
  const mediaRecorderRef = useRef<MediaRecorder | undefined>(undefined);
  const mediaStreamRef = useRef<MediaStream | undefined>(undefined);
  const localAudioContextRef = useRef<AudioContext | undefined>(undefined);
  const localAudioDestinationRef = useRef<MediaStreamAudioDestinationNode | undefined>(undefined);
  const localAudioSourceRef = useRef<MediaStreamAudioSourceNode | undefined>(undefined);
  const localAudioAnalyserRef = useRef<AnalyserNode | undefined>(undefined);
  const localAudioLevelTimerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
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
  const [originalTranscript, setOriginalTranscript] = useState<{ text: string; segments: TranscriptSegment[]; language?: string }>();
  const wakeLockRef = useRef<WakeLockSentinel | undefined>(undefined);
  const [partialText, setPartialText] = useState("");
  const [busy, setBusy] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [consent, setConsent] = useState(false);
  const [settingsInitialized, setSettingsInitialized] = useState(false);
  const [outputLanguage, setOutputLanguage] = useState("English");
  const [categoryOverride, setCategoryOverride] = useState("");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>([]);
  const [keytermsText, setKeytermsText] = useState("");
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("default");
  const [permissionState, setPermissionState] = useState<"prompt" | "granted" | "denied" | "unsupported" | "no-device">("prompt");
  const [restoredExpiredDraft, setRestoredExpiredDraft] = useState(false);
  const [inputLevel, setInputLevel] = useState(0);
  const [qualityWarning, setQualityWarning] = useState(false);
  const [backgroundedDuringRecording, setBackgroundedDuringRecording] = useState(false);
  const inputLevelRef = useRef(0);
  const lowLevelSinceRef = useRef<number | undefined>(undefined);
  const lowConfidenceSinceRef = useRef<number | undefined>(undefined);
  const signingOutRef = useRef(false);

  useEffect(() => {
    setConsent(sessionStorage.getItem("manan-consent-shown") === "1");
    const draft = sessionStorage.getItem("manan-transcript-draft");
    if (draft) setText(draft);
    if (sessionStorage.getItem("manan-session-expired") === "1") {
      setRestoredExpiredDraft(true);
      sessionStorage.removeItem("manan-session-expired");
    }
  }, []);

  useEffect(() => {
    if (!settings.data || settingsInitialized) return;
    setSelectedLanguages(settings.data.spokenLanguages);
    setKeytermsText(settings.data.keyterms.join(", "));
    setOutputLanguage(settings.data.outputLanguage);
    setTimezone(settings.data.timezoneConfigured === false ? Intl.DateTimeFormat().resolvedOptions().timeZone : settings.data.timezone);
    setSettingsInitialized(true);
  }, [settings.data, settingsInitialized]);

  const refreshAudioInputs = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const inputs = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === "audioinput");
    setAudioInputs(inputs);
    return inputs;
  }, []);

  useEffect(() => {
    void refreshAudioInputs();
    const handleDeviceChange = () => {
      void refreshAudioInputs().then(async (inputs) => {
        if (!recording) return;
        const chosenExists = selectedDeviceId === "default" || inputs.some((device) => device.deviceId === selectedDeviceId);
        const nextDevice = chosenExists ? selectedDeviceId : "default";
        if (!chosenExists) setSelectedDeviceId("default");
        try {
          if (listenerRef.current) await listenerRef.current.switchInputDevice(nextDevice);
          else if (mediaRecorderRef.current?.state === "recording") await switchBatchInputDevice(nextDevice);
          toast.info("Microphone input updated. Recording continued.");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "The microphone changed, but recording could not switch inputs.");
        }
      }).catch(() => undefined);
    };
    navigator.mediaDevices?.addEventListener?.("devicechange", handleDeviceChange);
    return () => navigator.mediaDevices?.removeEventListener?.("devicechange", handleDeviceChange);
  }, [recording, refreshAudioInputs, selectedDeviceId]);

  useEffect(() => {
    if (!recording) {
      lowLevelSinceRef.current = undefined;
      lowConfidenceSinceRef.current = undefined;
      setQualityWarning(false);
      return;
    }
    if (segments.some((segment) => segment.confidence !== undefined && segment.confidence < 0.6)) lowConfidenceSinceRef.current ??= Date.now();
    else lowConfidenceSinceRef.current = undefined;
    const timer = setInterval(() => {
      const now = Date.now();
      if (inputLevelRef.current < 0.02) lowLevelSinceRef.current ??= now;
      else lowLevelSinceRef.current = undefined;
      setQualityWarning(Boolean((lowLevelSinceRef.current && now - lowLevelSinceRef.current >= 5_000) || (lowConfidenceSinceRef.current && now - lowConfidenceSinceRef.current >= 5_000)));
    }, 500);
    return () => clearInterval(timer);
  }, [recording, segments]);

  useEffect(() => {
    if (!recording) return;
    const handleVisibility = () => { if (document.visibilityState === "hidden") setBackgroundedDuringRecording(true); };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [recording]);

  useEffect(() => {
    if (!recording) return;
    let active = true;
    if ("wakeLock" in navigator) void navigator.wakeLock.request("screen").then((lock) => {
      if (active) wakeLockRef.current = lock;
      else void lock.release();
    }).catch(() => undefined);
    timerRef.current = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - (startedAtRef.current ?? Date.now())) / 1000));
    }, 1000);
    return () => { active = false; if (timerRef.current) clearInterval(timerRef.current); void wakeLockRef.current?.release(); wakeLockRef.current = undefined; };
  }, [recording]);

  useEffect(() => () => {
    void listenerRef.current?.stop();
    mediaRecorderRef.current?.stop();
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    if (localAudioContextRef.current?.state !== "closed") void localAudioContextRef.current?.close();
    batch.cancel();
  }, [batch.cancel]);

  useEffect(() => {
    const handleSignOut = () => {
      signingOutRef.current = true;
      listenerRef.current?.dispose();
      listenerRef.current = undefined;
      mediaRecorderRef.current?.stop();
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = undefined;
      if (localAudioContextRef.current?.state !== "closed") void localAudioContextRef.current?.close();
      localAudioContextRef.current = undefined;
      batch.cancel();
    };
    window.addEventListener("manan:signout", handleSignOut);
    return () => window.removeEventListener("manan:signout", handleSignOut);
  }, [batch.cancel]);

  const availableLanguages = useMemo(() => {
    const live = capabilities.data?.streamingLanguages ?? [];
    const all = new Set([...live, ...(capabilities.data?.batchLanguages ?? [])]);
    return [...all].sort((left, right) => languageName(left).localeCompare(languageName(right)));
  }, [capabilities.data]);
  const needsBatch = selectTranscriptionMode(selectedLanguages, capabilities.data?.streamingLanguages ?? []) === "batch";
  const missingLiveLanguages = selectedLanguages.filter((code) => !capabilities.data?.streamingLanguages.includes(code));
  const rawKeyterms = keytermsText.split(/[,;\n]/u).map((term) => term.trim()).filter(Boolean);
  const maxKeytermLength = capabilities.data?.maxKeytermLength ?? 50;
  const keyterms = rawKeyterms.filter((term) => term.length <= maxKeytermLength).slice(0, capabilities.data?.maxKeyterms ?? 100);
  const enoughWords = meetsTranscriptMinimum(text, capabilities.data?.minWords ?? 30);

  const setLiveText = useCallback((value: string, nextSegments: TranscriptSegment[]) => {
    setText(value);
    setSegments(nextSegments);
    sessionStorage.setItem("manan-transcript-draft", value);
  }, []);

  const attachLocalAudioStream = useCallback((stream: MediaStream, startNewCapture = false) => {
    let context = localAudioContextRef.current;
    if (!context || context.state === "closed") {
      context = new AudioContext();
      localAudioContextRef.current = context;
      localAudioDestinationRef.current = context.createMediaStreamDestination();
    }
    const destination = localAudioDestinationRef.current;
    if (!destination) return;
    void context.resume();
    localAudioSourceRef.current?.disconnect();
    const source = context.createMediaStreamSource(stream);
    source.connect(destination);
    localAudioSourceRef.current = source;
    if (localAudioLevelTimerRef.current) clearInterval(localAudioLevelTimerRef.current);
    localAudioAnalyserRef.current?.disconnect();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    localAudioAnalyserRef.current = analyser;
    const samples = new Float32Array(analyser.fftSize);
    localAudioLevelTimerRef.current = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += sample * sample;
      const level = Math.min(1, Math.sqrt(sum / samples.length) * 4);
      inputLevelRef.current = level;
      setInputLevel(level);
    }, 100);
    if (startNewCapture || !mediaRecorderRef.current || mediaRecorderRef.current.state === "inactive") {
      const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
      const mimeType = candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate));
      const recorder = mimeType ? new MediaRecorder(destination.stream, { mimeType }) : new MediaRecorder(destination.stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (event) => { if (event.data.size > 0) audioPartsRef.current.push(event.data); };
      recorder.onerror = () => toast.error("The browser could not save local audio for transcript refinement.");
      recorder.onstop = () => {
        const blob = new Blob(audioPartsRef.current, { type: recorder.mimeType || "audio/webm" });
        if (!signingOutRef.current) setRecordedAudio(blob.size > 0 ? blob : undefined);
        if (localAudioContextRef.current?.state !== "closed") void localAudioContextRef.current?.close();
        localAudioContextRef.current = undefined;
        localAudioDestinationRef.current = undefined;
        localAudioSourceRef.current = undefined;
        localAudioAnalyserRef.current = undefined;
        if (localAudioLevelTimerRef.current) clearInterval(localAudioLevelTimerRef.current);
        localAudioLevelTimerRef.current = undefined;
        if (!listenerRef.current) setRecording(false);
      };
      recorder.start(1000);
    }
  }, []);

  async function switchBatchInputDevice(deviceId: string) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Microphone device switching is unavailable in this browser.");
    const replacement = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(deviceId !== "default" ? { deviceId: { exact: deviceId } } : {}) } });
    const previous = mediaStreamRef.current;
    mediaStreamRef.current = replacement;
    attachLocalAudioStream(replacement);
    previous?.getTracks().forEach((track) => track.stop());
  }

  const startBatchCapture = useCallback(async () => {
    signingOutRef.current = false;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("This browser does not support local audio recording.");
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(selectedDeviceId !== "default" ? { deviceId: { exact: selectedDeviceId } } : {}) } });
    mediaStreamRef.current = stream;
    audioPartsRef.current = [];
    setRecordedAudio(undefined);
    setOriginalTranscript(undefined);
    setPermissionState("granted");
    setBackgroundedDuringRecording(false);
    await refreshAudioInputs();
    attachLocalAudioStream(stream, true);
    startedAtRef.current = Date.now();
    setElapsedSeconds(0);
    setConnectionStatus("connected");
    setRecording(true);
  }, [attachLocalAudioStream, refreshAudioInputs, selectedDeviceId]);

  const start = useCallback(async () => {
    try {
      if (needsBatch) {
        await startBatchCapture();
        return;
      }
      audioPartsRef.current = [];
      signingOutRef.current = false;
      setRecordedAudio(undefined);
      setBackgroundedDuringRecording(false);
      const token = await getToken();
      if (!token) throw new Error("Your sign-in session expired.");
      const mic = await startMicrophoneListener({
        serverUrl: window.location.origin,
        clerkToken: token,
        getToken,
        sessionId: crypto.randomUUID(),
        inputDeviceId: selectedDeviceId,
        ...(selectedLanguages.length ? { languageCodes: selectedLanguages } : {}),
        ...(keyterms.length ? { keyterms } : {}),
        onMediaStream: (stream) => {
          if (typeof MediaRecorder === "undefined") return;
          mediaStreamRef.current = stream;
          if (mediaRecorderRef.current?.state === "recording") {
            try {
              attachLocalAudioStream(stream);
            } catch {
              // Local audio is only used for refinement; keep the live socket session running.
              toast.info("Live captions are still active, but this browser could not save a local audio copy for refinement.");
            }
          }
        },
        onConnectionStatus: setConnectionStatus,
        onLevel: (level) => { inputLevelRef.current = level; setInputLevel(level); },
        onWarning: (message) => toast.info(message),
        onAuthExpired: () => {
          sessionStorage.setItem("manan-session-expired", "1");
          window.location.assign(`/sign-in?redirect_url=${encodeURIComponent("/record")}`);
        },
        onPartial: (event) => { setPartialText(event.text); setLiveText(event.text, event.segments); },
        onFinal: (event) => {
          setPartialText("");
          setLiveText(event.text, event.segments);
          setDetectedLanguage(event.language);
        },
        onError: (error) => toast.error(error.message),
      });
      listenerRef.current = mic;
      if (mediaStreamRef.current) {
        try {
          attachLocalAudioStream(mediaStreamRef.current, true);
        } catch {
          toast.info("Live captions are active. Local audio refinement is unavailable in this browser.");
        }
      }
      setPermissionState("granted");
      await refreshAudioInputs();
      setOriginalTranscript(undefined);
      setListener(mic);
      startedAtRef.current = Date.now();
      setElapsedSeconds(0);
      setRecording(true);
    } catch (error) {
      const errorName = error instanceof DOMException ? error.name : "";
      if (errorName === "NotAllowedError" || errorName === "SecurityError") setPermissionState("denied");
      else if (errorName === "NotFoundError" || errorName === "DevicesNotFoundError") setPermissionState("no-device");
      else if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") setPermissionState("unsupported");
      if (!needsBatch) {
        toast.info("Live captions are unavailable. Recording locally for transcription after you stop.");
        try { await startBatchCapture(); return; }
        catch (fallbackError) { error = fallbackError; }
      }
      toast.error(error instanceof Error ? error.message : "Microphone could not start.");
    }
  }, [attachLocalAudioStream, getToken, keyterms, needsBatch, refreshAudioInputs, selectedDeviceId, selectedLanguages, setLiveText, startBatchCapture]);

  async function stop() {
    if (listenerRef.current) {
      const active = listenerRef.current;
      listenerRef.current = undefined;
      setListener(undefined);
      await active.stop();
      await stopLocalAudioCapture();
      return;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") await stopLocalAudioCapture();
  }

  async function stopLocalAudioCapture() {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") await new Promise<void>((resolve) => {
      recorder.addEventListener("stop", () => resolve(), { once: true });
      recorder.stop();
    });
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = undefined;
  }

  async function changeInputDevice(deviceId: string) {
    setSelectedDeviceId(deviceId);
    if (!recording) return;
    try {
      if (listenerRef.current) await listenerRef.current.switchInputDevice(deviceId);
      else if (mediaRecorderRef.current?.state === "recording") await switchBatchInputDevice(deviceId);
      toast.success("Microphone changed. Recording continued.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change the microphone.");
    }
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
      if (text && !originalTranscript) setOriginalTranscript({ text, segments, ...(detectedLanguage ? { language: detectedLanguage } : {}) });
      setLiveText(result.text, result.segments);
      setPartialText("");
      setDetectedLanguage(result.language);
      if (result.quality === "low") toast.warning("Some words may need review. Check the transcript before processing.");
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) toast.error(error instanceof Error ? error.message : "Transcription failed.");
    } finally {
      setTranscribing(false);
    }
  }

  function revertRefinement() {
    if (!originalTranscript) return;
    setLiveText(originalTranscript.text, originalTranscript.segments);
    setDetectedLanguage(originalTranscript.language);
    setOriginalTranscript(undefined);
    toast.success("Restored the earlier transcript");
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
          outputLanguage,
          userTimezone: timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      const oid = z.object({ $oid: z.string() }).safeParse(conversation._id);
      const rawId = conversation.id ?? (typeof conversation._id === "string" ? conversation._id : oid.success ? oid.data.$oid : "");
      if (!rawId) throw new Error("Conversation was created without an ID.");
      try {
        await apiRequest("/api/conversations/" + encodeURIComponent(rawId) + "/run", RunSchema, {
          method: "POST",
          body: JSON.stringify(categoryOverride ? { category: categoryOverride } : {}),
        });
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 409 && error.runId)) throw error;
        toast.info("A processing run is already active. Reopening that run.");
      }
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
      {restoredExpiredDraft && <p role="status" className="mb-4 rounded-md border border-amber-500/40 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-50">{text ? "Your session expired. Your transcript draft was restored. Sign in to continue." : "Your session expired. Sign in to continue."}</p>}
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
          <Textarea value={keytermsText} onChange={(event) => setKeytermsText(event.target.value)} disabled={recording || !capabilities.data?.keyterms} rows={4} maxLength={5000} className="mt-2" placeholder="Names, medicines, or subject terms" />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">{keyterms.length}/{capabilities.data?.maxKeyterms ?? 100} terms · max {maxKeytermLength} characters each</span>
          {rawKeyterms.some((term) => term.length > maxKeytermLength) && <span className="mt-1 block text-xs text-destructive">Remove terms longer than {maxKeytermLength} characters.</span>}
        </label>
      </div>
      {audioInputs.length > 1 && <label className="mb-4 block text-sm font-medium">Microphone
        <select value={selectedDeviceId} onChange={(event) => void changeInputDevice(event.target.value)} className="mt-2 h-11 w-full rounded-lg border bg-background px-3" aria-label="Microphone input">
          <option value="default">System default</option>
          {audioInputs.filter((device) => device.deviceId && device.deviceId !== "default").map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Microphone ${index + 1}`}</option>)}
        </select>
      </label>}
      {permissionState === "prompt" && <p className="mb-4 text-xs text-muted-foreground">Allow microphone access when your browser asks. Recording requires HTTPS or localhost.</p>}
      {permissionState === "denied" && <p role="alert" className="mb-4 rounded-md border border-destructive/40 p-3 text-sm text-destructive">Microphone access is blocked. Allow it in this site’s browser permissions, then try again.</p>}
      {permissionState === "no-device" && <p role="alert" className="mb-4 rounded-md border border-destructive/40 p-3 text-sm text-destructive">No microphone was found. Connect a microphone and try again.</p>}
      {permissionState === "unsupported" && <p role="alert" className="mb-4 rounded-md border border-destructive/40 p-3 text-sm text-destructive">This browser cannot record audio here. Open Manan on a supported browser over HTTPS.</p>}
      <p className="mb-5 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground" aria-live="polite">{modeNotice}</p>

      {!recording && <label className="mb-5 block text-sm font-medium">Category <span className="font-normal text-muted-foreground">(Auto by default)</span>
        <select value={categoryOverride} onChange={(event) => setCategoryOverride(event.target.value)} className="mt-2 h-11 w-full rounded-lg border bg-background px-3" aria-label="Conversation category">
          <option value="">Auto</option>
          <option value="classroom">Classroom</option>
          <option value="workMeeting">Work meeting</option>
          <option value="brainstorming">Brainstorming</option>
          <option value="dayToDay">Day-to-day</option>
        </select>
      </label>}

      {recording && <div className="mb-4" role="meter" aria-label="Microphone input level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(inputLevel * 100)}><div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground"><Volume2 className="size-3.5"/>Microphone level</div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-100" style={{ width: `${Math.round(inputLevel * 100)}%` }}/></div></div>}
      {recording && qualityWarning && <p role="status" className="mb-4 flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-50"><AlertTriangle className="size-4 shrink-0"/>Audio may be too quiet or noisy. Move closer to the microphone and speak clearly.</p>}
      {backgroundedDuringRecording && <p role="status" className="mb-4 rounded-md border bg-muted p-3 text-sm">Your tab was in the background while recording. Check that the transcript continued when you return.</p>}

      <div className="flex justify-center py-5">{recording
        ? <Button variant="destructive" size="icon" className="size-16 rounded-full" onClick={() => void stop()} aria-label="Stop recording"><Square className="size-5" /></Button>
        : <Button size="icon" className="size-16 rounded-full" onClick={() => void start()} disabled={!canStart || !consent} aria-label="Start recording"><Mic className="size-6" /></Button>}
      </div>
      {!consent && <p className="mb-4 text-center text-xs text-muted-foreground">Confirm the recording notice to enable your microphone.</p>}
      {recording && <p className="mb-4 text-center text-sm text-muted-foreground">Tap stop when you’re done.</p>}

      {recordedAudio && <div className="mb-5 rounded-lg border p-4"><p className="mb-3 text-sm">Audio stays in memory. It is sent to AssemblyAI only when you choose transcription or improve accuracy; Manan doesn’t store the audio.</p><div className="flex flex-wrap gap-2"><Button onClick={() => void transcribeRecordedAudio()} disabled={transcribing}>{transcribing && <LoaderCircle className="size-4 animate-spin" />}{transcribing ? `Transcribing · ${batch.status}` : text ? "Improve accuracy" : "Transcribe recording"}</Button>{originalTranscript && <Button variant="outline" onClick={revertRefinement} disabled={transcribing}>Revert</Button>}</div></div>}
      {batch.error && <p role="alert" className="mb-4 text-sm text-destructive">{batch.error}</p>}

      <label className="mb-2 block text-sm font-medium" htmlFor="transcript">Transcript</label>
      {recording && partialText && <p className="mb-2 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground" aria-live="polite"><span className="font-medium">Live partial · </span>{partialText}</p>}
      {segments.some((segment) => segment.confidence !== undefined && segment.confidence < 0.6) && <p className="mb-2 rounded-md bg-amber-100 px-3 py-2 text-xs text-amber-950 dark:bg-amber-950 dark:text-amber-100">Amber-highlighted words have lower transcription confidence. Please review them.</p>}
      <TranscriptEditor text={text} segments={segments} language={detectedLanguage} onChange={(value) => { setText(value); setSegments([]); sessionStorage.setItem("manan-transcript-draft", value); }}/>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted-foreground">{countTranscriptWords(text)} words · {segments.length} timed segments{detectedLanguage ? ` · ${languageName(detectedLanguage)}` : ""}</p><Button onClick={() => void process()} disabled={recording || busy || transcribing || !enoughWords || !text.trim()}>{busy && <LoaderCircle className="size-4 animate-spin" />}{enoughWords ? "Process conversation" : `Capture at least ${capabilities.data?.minWords ?? 30} words`}</Button></div>
    </CardContent></Card>
  </div>;
}
