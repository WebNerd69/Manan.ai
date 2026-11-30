"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSafeAuth, useClerkConfigured, useFeatureConfigured } from "@src/providers/clerk-safe";
import { useRouter } from "next/navigation";
import {
    AlertTriangle,
    Check,
    ChevronDown,
    ChevronRight,
    FolderOpen,
    Globe,
    LoaderCircle,
    Mic,
    Plus,
    Settings,
    Square,
    Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import {
    startMicrophoneListener,
    type MicrophoneListener,
} from "@/agents/listener/microphoneListener";
import { ApiError, apiRequest } from "@src/lib/apiClient";
import { useCapabilities } from "@src/hooks/useCapabilities";
import { useBatchTranscription } from "@src/hooks/useBatchTranscription";
import { useSettings } from "@src/hooks/useSettings";
import { PageHeader } from "@src/components/layout/PageHeader";
import { Button } from "@src/components/ui/button";
import { Card, CardContent } from "@src/components/ui/card";
import { Textarea } from "@src/components/ui/textarea";
import { TranscriptEditor } from "@src/components/recording/TranscriptEditor";
import {
    countTranscriptWords,
    meetsTranscriptMinimum,
    selectTranscriptionMode,
} from "@src/lib/transcriptionMode";
import { languageName } from "@src/lib/languages";
import { TranscriptSegmentSchema, type TranscriptSegment } from "@src/types/client";

const CreatedSchema = z
    .object({ _id: z.unknown().optional(), id: z.string().optional() })
    .passthrough();
const RunSchema = z
    .object({ runId: z.string().optional(), status: z.string().optional() })
    .passthrough();
const CATEGORY_OPTIONS = [
    { value: "", label: "Auto" },
    { value: "classroom", label: "Classroom" },
    { value: "workMeeting", label: "Work meeting" },
    { value: "brainstorming", label: "Brainstorming" },
    { value: "dayToDay", label: "Day-to-day" },
] as const;

type SettingsPanel = "languages" | "category" | "words";

export function Recorder() {
    const clerkConfigured = useClerkConfigured();
    const assemblyConfigured = useFeatureConfigured("assemblyai");
    const geminiConfigured = useFeatureConfigured("gemini");
    const { getToken } = useSafeAuth();
    const router = useRouter();
    const capabilities = useCapabilities();
    const settings = useSettings();
    const batch = useBatchTranscription();
    const [listener, setListener] = useState<MicrophoneListener>();
    const listenerRef = useRef<MicrophoneListener | undefined>(undefined);
    const mediaRecorderRef = useRef<MediaRecorder | undefined>(undefined);
    const mediaStreamRef = useRef<MediaStream | undefined>(undefined);
    const localAudioContextRef = useRef<AudioContext | undefined>(undefined);
    const localAudioDestinationRef = useRef<MediaStreamAudioDestinationNode | undefined>(
        undefined,
    );
    const localAudioSourceRef = useRef<MediaStreamAudioSourceNode | undefined>(undefined);
    const localAudioAnalyserRef = useRef<AnalyserNode | undefined>(undefined);
    const localAudioLevelTimerRef = useRef<ReturnType<typeof setInterval> | undefined>(
        undefined,
    );
    const audioPartsRef = useRef<Blob[]>([]);
    const startedAtRef = useRef<number | undefined>(undefined);
    const timerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
    const [recording, setRecording] = useState(false);
    const [connectionStatus, setConnectionStatus] = useState<
        "connecting" | "connected" | "reconnecting"
    >("connecting");
    const [elapsedSeconds, setElapsedSeconds] = useState(0);
    const [text, setText] = useState("");
    const [segments, setSegments] = useState<TranscriptSegment[]>([]);
    const [detectedLanguage, setDetectedLanguage] = useState<string>();
    const [recordedAudio, setRecordedAudio] = useState<Blob>();
    const [originalTranscript, setOriginalTranscript] = useState<{
        text: string;
        segments: TranscriptSegment[];
        language?: string;
    }>();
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
    const [permissionState, setPermissionState] = useState<
        "prompt" | "granted" | "denied" | "unsupported" | "no-device"
    >("prompt");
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
        setTimezone(
            settings.data.timezoneConfigured === false
                ? Intl.DateTimeFormat().resolvedOptions().timeZone
                : settings.data.timezone,
        );
        setSettingsInitialized(true);
    }, [settings.data, settingsInitialized]);

    const refreshAudioInputs = useCallback(async () => {
        if (!navigator.mediaDevices?.enumerateDevices) return [];
        const inputs = (await navigator.mediaDevices.enumerateDevices()).filter(
            (device) => device.kind === "audioinput",
        );
        setAudioInputs(inputs);
        return inputs;
    }, []);

    useEffect(() => {
        void refreshAudioInputs();
        const handleDeviceChange = () => {
            void refreshAudioInputs()
                .then(async (inputs) => {
                    if (!recording) return;
                    const chosenExists =
                        selectedDeviceId === "default" ||
                        inputs.some((device) => device.deviceId === selectedDeviceId);
                    const nextDevice = chosenExists ? selectedDeviceId : "default";
                    if (!chosenExists) setSelectedDeviceId("default");
                    try {
                        if (listenerRef.current)
                            await listenerRef.current.switchInputDevice(nextDevice);
                        else if (mediaRecorderRef.current?.state === "recording")
                            await switchBatchInputDevice(nextDevice);
                        toast.info("Microphone input updated. Recording continued.");
                    } catch (error) {
                        toast.error(
                            error instanceof Error
                                ? error.message
                                : "The microphone changed, but recording could not switch inputs.",
                        );
                    }
                })
                .catch(() => undefined);
        };
        navigator.mediaDevices?.addEventListener?.("devicechange", handleDeviceChange);
        return () =>
            navigator.mediaDevices?.removeEventListener?.(
                "devicechange",
                handleDeviceChange,
            );
    }, [recording, refreshAudioInputs, selectedDeviceId]);

    useEffect(() => {
        if (!recording) {
            lowLevelSinceRef.current = undefined;
            lowConfidenceSinceRef.current = undefined;
            setQualityWarning(false);
            return;
        }
        if (
            segments.some(
                (segment) => segment.confidence !== undefined && segment.confidence < 0.6,
            )
        )
            lowConfidenceSinceRef.current ??= Date.now();
        else lowConfidenceSinceRef.current = undefined;
        const timer = setInterval(() => {
            const now = Date.now();
            if (inputLevelRef.current < 0.02) lowLevelSinceRef.current ??= now;
            else lowLevelSinceRef.current = undefined;
            setQualityWarning(
                Boolean(
                    (lowLevelSinceRef.current &&
                        now - lowLevelSinceRef.current >= 5_000) ||
                    (lowConfidenceSinceRef.current &&
                        now - lowConfidenceSinceRef.current >= 5_000),
                ),
            );
        }, 500);
        return () => clearInterval(timer);
    }, [recording, segments]);

    useEffect(() => {
        if (!recording) return;
        const handleVisibility = () => {
            if (document.visibilityState === "hidden")
                setBackgroundedDuringRecording(true);
        };
        document.addEventListener("visibilitychange", handleVisibility);
        return () => document.removeEventListener("visibilitychange", handleVisibility);
    }, [recording]);

    useEffect(() => {
        if (!recording) return;
        let active = true;
        if ("wakeLock" in navigator)
            void navigator.wakeLock
                .request("screen")
                .then((lock) => {
                    if (active) wakeLockRef.current = lock;
                    else void lock.release();
                })
                .catch(() => undefined);
        timerRef.current = setInterval(() => {
            setElapsedSeconds(
                Math.floor((Date.now() - (startedAtRef.current ?? Date.now())) / 1000),
            );
        }, 1000);
        return () => {
            active = false;
            if (timerRef.current) clearInterval(timerRef.current);
            void wakeLockRef.current?.release();
            wakeLockRef.current = undefined;
        };
    }, [recording]);

    useEffect(
        () => () => {
            void listenerRef.current?.stop();
            mediaRecorderRef.current?.stop();
            mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
            if (localAudioContextRef.current?.state !== "closed")
                void localAudioContextRef.current?.close();
            batch.cancel();
        },
        [batch.cancel],
    );

    useEffect(() => {
        const handleSignOut = () => {
            signingOutRef.current = true;
            listenerRef.current?.dispose();
            listenerRef.current = undefined;
            mediaRecorderRef.current?.stop();
            mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
            mediaStreamRef.current = undefined;
            if (localAudioContextRef.current?.state !== "closed")
                void localAudioContextRef.current?.close();
            localAudioContextRef.current = undefined;
            batch.cancel();
        };
        window.addEventListener("manan:signout", handleSignOut);
        return () => window.removeEventListener("manan:signout", handleSignOut);
    }, [batch.cancel]);

    const availableLanguages = useMemo(() => {
        const live = capabilities.data?.streamingLanguages ?? [];
        const all = new Set([...live, ...(capabilities.data?.batchLanguages ?? [])]);
        const priority = ["en", "hi", "bn"];
        const allowed = new Set([...live, ...priority]);
        return [...all]
            .filter((code) => allowed.has(code))
            .sort((left, right) => {
                const leftPriority = priority.indexOf(left);
                const rightPriority = priority.indexOf(right);
                if (leftPriority !== -1 || rightPriority !== -1) {
                    if (leftPriority === -1) return 1;
                    if (rightPriority === -1) return -1;
                    return leftPriority - rightPriority;
                }
                return languageName(left).localeCompare(languageName(right));
            });
    }, [capabilities.data]);
    const needsBatch =
        selectTranscriptionMode(
            selectedLanguages,
            capabilities.data?.streamingLanguages ?? [],
        ) === "batch";
    const missingLiveLanguages = selectedLanguages.filter(
        (code) => !capabilities.data?.streamingLanguages.includes(code),
    );
    const rawKeyterms = keytermsText
        .split(/[,;\n]/u)
        .map((term) => term.trim())
        .filter(Boolean);
    const maxKeytermLength = capabilities.data?.maxKeytermLength ?? 50;
    const keyterms = rawKeyterms
        .filter((term) => term.length <= maxKeytermLength)
        .slice(0, capabilities.data?.maxKeyterms ?? 100);
    const enoughWords = meetsTranscriptMinimum(text, capabilities.data?.minWords ?? 30);

    const setLiveText = useCallback(
        (value: string, nextSegments: TranscriptSegment[]) => {
            setText(value);
            setSegments(nextSegments);
            sessionStorage.setItem("manan-transcript-draft", value);
        },
        [],
    );

    const attachLocalAudioStream = useCallback(
        (stream: MediaStream, startNewCapture = false) => {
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
            if (localAudioLevelTimerRef.current)
                clearInterval(localAudioLevelTimerRef.current);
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
            if (
                startNewCapture ||
                !mediaRecorderRef.current ||
                mediaRecorderRef.current.state === "inactive"
            ) {
                const candidates = [
                    "audio/webm;codecs=opus",
                    "audio/webm",
                    "audio/ogg;codecs=opus",
                ];
                const mimeType = candidates.find((candidate) =>
                    MediaRecorder.isTypeSupported(candidate),
                );
                const recorder = mimeType
                    ? new MediaRecorder(destination.stream, { mimeType })
                    : new MediaRecorder(destination.stream);
                mediaRecorderRef.current = recorder;
                recorder.ondataavailable = (event) => {
                    if (event.data.size > 0) audioPartsRef.current.push(event.data);
                };
                recorder.onerror = () =>
                    toast.error(
                        "The browser could not save local audio for transcript refinement.",
                    );
                recorder.onstop = () => {
                    const blob = new Blob(audioPartsRef.current, {
                        type: recorder.mimeType || "audio/webm",
                    });
                    if (!signingOutRef.current)
                        setRecordedAudio(blob.size > 0 ? blob : undefined);
                    if (localAudioContextRef.current?.state !== "closed")
                        void localAudioContextRef.current?.close();
                    localAudioContextRef.current = undefined;
                    localAudioDestinationRef.current = undefined;
                    localAudioSourceRef.current = undefined;
                    localAudioAnalyserRef.current = undefined;
                    if (localAudioLevelTimerRef.current)
                        clearInterval(localAudioLevelTimerRef.current);
                    localAudioLevelTimerRef.current = undefined;
                    if (!listenerRef.current) setRecording(false);
                };
                recorder.start(1000);
            }
        },
        [],
    );

    async function switchBatchInputDevice(deviceId: string) {
        if (!navigator.mediaDevices?.getUserMedia)
            throw new Error(
                "Microphone device switching is unavailable in this browser.",
            );
        const replacement = await navigator.mediaDevices.getUserMedia({
            audio: {
                channelCount: 1,
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
                ...(deviceId !== "default" ? { deviceId: { exact: deviceId } } : {}),
            },
        });
        const previous = mediaStreamRef.current;
        mediaStreamRef.current = replacement;
        attachLocalAudioStream(replacement);
        previous?.getTracks().forEach((track) => track.stop());
    }

    const startBatchCapture = useCallback(async () => {
        signingOutRef.current = false;
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined")
            throw new Error("This browser does not support local audio recording.");
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
                channelCount: 1,
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
                ...(selectedDeviceId !== "default"
                    ? { deviceId: { exact: selectedDeviceId } }
                    : {}),
            },
        });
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
                            toast.info(
                                "Live captions are still active, but this browser could not save a local audio copy for refinement.",
                            );
                        }
                    }
                },
                onConnectionStatus: setConnectionStatus,
                onLevel: (level) => {
                    inputLevelRef.current = level;
                    setInputLevel(level);
                },
                onWarning: (message) => toast.info(message),
                onAuthExpired: () => {
                    sessionStorage.setItem("manan-session-expired", "1");
                    window.location.assign(
                        `/sign-in?redirect_url=${encodeURIComponent("/record")}`,
                    );
                },
                onPartial: (event) => {
                    setPartialText(event.text);
                    setLiveText(event.text, event.segments);
                },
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
                    toast.info(
                        "Live captions are active. Local audio refinement is unavailable in this browser.",
                    );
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
            if (errorName === "NotAllowedError" || errorName === "SecurityError")
                setPermissionState("denied");
            else if (
                errorName === "NotFoundError" ||
                errorName === "DevicesNotFoundError"
            )
                setPermissionState("no-device");
            else if (
                !window.isSecureContext ||
                !navigator.mediaDevices?.getUserMedia ||
                typeof MediaRecorder === "undefined"
            )
                setPermissionState("unsupported");
            if (!needsBatch) {
                toast.info(
                    "Live captions are unavailable. Recording locally for transcription after you stop.",
                );
                try {
                    await startBatchCapture();
                    return;
                } catch (fallbackError) {
                    error = fallbackError;
                }
            }
            toast.error(
                error instanceof Error ? error.message : "Microphone could not start.",
            );
        }
    }, [
        attachLocalAudioStream,
        getToken,
        keyterms,
        needsBatch,
        refreshAudioInputs,
        selectedDeviceId,
        selectedLanguages,
        setLiveText,
        startBatchCapture,
    ]);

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
        if (recorder && recorder.state !== "inactive")
            await new Promise<void>((resolve) => {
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
            if (listenerRef.current)
                await listenerRef.current.switchInputDevice(deviceId);
            else if (mediaRecorderRef.current?.state === "recording")
                await switchBatchInputDevice(deviceId);
            toast.success("Microphone changed. Recording continued.");
        } catch (error) {
            toast.error(
                error instanceof Error
                    ? error.message
                    : "Could not change the microphone.",
            );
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
            if (text && !originalTranscript)
                setOriginalTranscript({
                    text,
                    segments,
                    ...(detectedLanguage ? { language: detectedLanguage } : {}),
                });
            setLiveText(result.text, result.segments);
            setPartialText("");
            setDetectedLanguage(result.language);
            if (result.quality === "low")
                toast.warning(
                    "Some words may need review. Check the transcript before processing.",
                );
        } catch (error) {
            if (!(error instanceof DOMException && error.name === "AbortError"))
                toast.error(
                    error instanceof Error ? error.message : "Transcription failed.",
                );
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
                    userTimezone:
                        timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
                }),
            });
            const oid = z.object({ $oid: z.string() }).safeParse(conversation._id);
            const rawId =
                conversation.id ??
                (typeof conversation._id === "string"
                    ? conversation._id
                    : oid.success
                      ? oid.data.$oid
                      : "");
            if (!rawId) throw new Error("Conversation was created without an ID.");
            try {
                await apiRequest(
                    "/api/conversations/" + encodeURIComponent(rawId) + "/run",
                    RunSchema,
                    {
                        method: "POST",
                        body: JSON.stringify(
                            categoryOverride ? { category: categoryOverride } : {},
                        ),
                    },
                );
            } catch (error) {
                if (!(error instanceof ApiError && error.status === 409 && error.runId))
                    throw error;
                toast.info("A processing run is already active. Reopening that run.");
            }
            sessionStorage.removeItem("manan-transcript-draft");
            router.push("/conversations/" + encodeURIComponent(rawId));
        } catch (error) {
            toast.error(
                error instanceof Error ? error.message : "Processing could not start.",
            );
        } finally {
            setBusy(false);
        }
    }

    const canStart = !capabilities.isPending && !recording && !busy && !transcribing;
    const modeNotice = needsBatch
        ? `Live captions aren’t available for ${missingLiveLanguages.map(languageName).join(", ")}. We’ll transcribe after you stop.`
        : "Live captions are available for your selected languages.";
    const timer = `${Math.floor(elapsedSeconds / 60)
        .toString()
        .padStart(2, "0")}:${(elapsedSeconds % 60).toString().padStart(2, "0")}`;

    // ---- UI-only state (no behaviour above this line was changed) ----
    const [openPanel, setOpenPanel] = useState<SettingsPanel | null>(null);
    const [deviceOpen, setDeviceOpen] = useState(false);
    const [languageSearch, setLanguageSearch] = useState("");
    const [reviewOpen, setReviewOpen] = useState(false);
    const deviceMenuRef = useRef<HTMLDivElement>(null);
    const rootRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!deviceOpen) return;
        const handlePointer = (event: MouseEvent) => {
            const target = event.target as Element;
            if (target.closest?.("[data-device-trigger]")) return;
            if (!deviceMenuRef.current?.contains(target as Node)) setDeviceOpen(false);
        };
        const handleKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") setDeviceOpen(false);
        };
        document.addEventListener("mousedown", handlePointer);
        document.addEventListener("keydown", handleKey);
        return () => {
            document.removeEventListener("mousedown", handlePointer);
            document.removeEventListener("keydown", handleKey);
        };
    }, [deviceOpen]);

    // Settings panels belong to the idle state: close them when recording starts.
    useEffect(() => {
        if (recording) setOpenPanel(null);
    }, [recording]);

    // FIX (phones): the app shell around this page (min-h-screen / 100vh,
    // bottom padding for a nav bar, etc.) can add height that this component
    // can't control, so the page scrolls even when everything already fits.
    // This effect checks whether the content really fits on screen. If it does,
    // it stops the page (and any scrollable parent) from scrolling. If the
    // content is genuinely taller than the screen (for example a long warning
    // is showing), it leaves normal scrolling alone so nothing gets cut off.
    useEffect(() => {
        const root = rootRef.current;
        if (!root || typeof window === "undefined") return;
        const phone = window.matchMedia("(max-width: 639.98px)");
        let restore: Array<() => void> = [];

        const release = () => {
            restore.forEach((undo) => undo());
            restore = [];
        };
        const lock = (element: HTMLElement) => {
            const previousOverflow = element.style.overflowY;
            const previousOverscroll = element.style.overscrollBehaviorY;
            element.style.overflowY = "hidden";
            element.style.overscrollBehaviorY = "none";
            restore.push(() => {
                element.style.overflowY = previousOverflow;
                element.style.overscrollBehaviorY = previousOverscroll;
            });
        };

        const apply = () => {
            release();
            if (!phone.matches) return;
            const scrollers: HTMLElement[] = [document.documentElement, document.body];
            for (
                let element = root.parentElement;
                element && element !== document.body;
                element = element.parentElement
            ) {
                const overflowY = getComputedStyle(element).overflowY;
                if (overflowY === "auto" || overflowY === "scroll")
                    scrollers.push(element);
            }
            // Someone is already scrolled down: the content is taller than the
            // screen, so do not trap them.
            if (window.scrollY > 1 || scrollers.some((element) => element.scrollTop > 1))
                return;
            const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
            const rect = root.getBoundingClientRect();
            // Make sure the bottom of the page is on screen and not hidden under a
            // fixed bar before locking.
            const probeY = Math.min(rect.bottom, viewportHeight) - 12;
            const covering = document.elementFromPoint(window.innerWidth / 2, probeY);
            const fits =
                rect.bottom <= viewportHeight + 1 &&
                covering !== null &&
                root.contains(covering);
            if (fits) scrollers.forEach(lock);
        };

        apply();
        const observer =
            typeof ResizeObserver !== "undefined"
                ? new ResizeObserver(() => apply())
                : undefined;
        observer?.observe(root);
        window.addEventListener("resize", apply);
        phone.addEventListener("change", apply);
        return () => {
            observer?.disconnect();
            window.removeEventListener("resize", apply);
            phone.removeEventListener("change", apply);
            release();
        };
    }, []);

    const minWords = capabilities.data?.minWords ?? 30;
    const wordTotal = countTranscriptWords(text);
    const wordProgress = Math.min(100, Math.round((wordTotal / minWords) * 100));
    const keytermsSupported = Boolean(capabilities.data?.keyterms);
    const maxKeyterms = capabilities.data?.maxKeyterms ?? 100;
    const tooLongKeyterms = rawKeyterms.some((term) => term.length > maxKeytermLength);
    const filteredLanguages = availableLanguages.filter((code) =>
        languageName(code).toLowerCase().includes(languageSearch.trim().toLowerCase()),
    );
    const languageSummary =
        selectedLanguages.length === 0
            ? "Auto-detect language"
            : selectedLanguages.length <= 2
              ? selectedLanguages.map(languageName).join(", ")
              : `${languageName(selectedLanguages[0] as string)} +${selectedLanguages.length - 1}`;
    const categorySummary =
        categoryOverride === ""
            ? "Category: Auto"
            : (CATEGORY_OPTIONS.find((option) => option.value === categoryOverride)
                  ?.label ?? "Category: Auto");
    const wordsSummary = keyterms.length
        ? `${keyterms.length} custom word${keyterms.length === 1 ? "" : "s"}`
        : "Add words to recognise";
    const micReady = canStart && consent && clerkConfigured && assemblyConfigured;
    const canProcess = !(
        recording ||
        busy ||
        transcribing ||
        !enoughWords ||
        !text.trim() || !geminiConfigured
    );
    const sheetOpen = (openPanel !== null && !recording) || deviceOpen;

    // Short labels for the phone tiles and the transcript preview.
    const previewText = text.length > 160 ? `…${text.slice(-160)}` : text;
    const shortLanguage =
        selectedLanguages.length === 0
            ? "Auto"
            : selectedLanguages.length === 1
              ? languageName(selectedLanguages[0] as string)
              : `${selectedLanguages.length} chosen`;
    const shortCategory =
        categoryOverride === ""
            ? "Auto"
            : (CATEGORY_OPTIONS.find((option) => option.value === categoryOverride)
                  ?.label ?? "Auto");
    const shortWords = keyterms.length ? `${keyterms.length} added` : "None";
    const activeDevice = audioInputs.find(
        (device) => device.deviceId === selectedDeviceId,
    );
    const shortMic =
        selectedDeviceId === "default" || !activeDevice
            ? "Default"
            : activeDevice.label || "Selected";

    // Light haptic tick on touch devices (silently ignored elsewhere).
    function tap() {
        if (typeof navigator !== "undefined" && "vibrate" in navigator)
            navigator.vibrate(12);
    }

    function closeSheets() {
        setOpenPanel(null);
        setDeviceOpen(false);
    }

    function toggleLanguage(code: string) {
        const next = selectedLanguages.includes(code)
            ? selectedLanguages.filter((item) => item !== code)
            : [...selectedLanguages, code];
        if (next.length > 12) {
            toast.error("Choose up to 12 spoken languages.");
            return;
        }
        tap();
        setSelectedLanguages(next);
    }

    function togglePanel(panel: SettingsPanel) {
        tap();
        setOpenPanel((current) => (current === panel ? null : panel));
        setDeviceOpen(false);
    }

    // ---- Motion + mobile helpers ----
    const WAVE_WEIGHTS = [0.45, 0.7, 0.9, 1, 0.85, 0.65, 0.5];
    // Tactile "pressable" look used on phones (button sinks when pressed).
    const press =
        "max-sm:shadow-[0_4px_0_0_rgb(0_0_0/0.22)] max-sm:active:translate-y-[3px] max-sm:active:shadow-[0_1px_0_0_rgb(0_0_0/0.22)]";
    const collapse = (open: boolean) =>
        `grid transition-[grid-template-rows,opacity,visibility,transform] duration-300 ease-out ${
            open
                ? "visible grid-rows-[1fr] opacity-100"
                : "invisible grid-rows-[0fr] opacity-0"
        }`;
    // Inline accordion on desktop, bottom sheet on phones.
    const panelWrap = (open: boolean) =>
        `${collapse(open)} max-sm:fixed max-sm:inset-x-0 max-sm:top-50 max-sm:bottom-auto max-sm:z-[100] max-sm:grid-rows-[1fr] transition-all duration-300 ease-out ${
            open
                ? "max-sm:visible max-sm:translate-y-0 max-sm:opacity-100"
                : "max-sm:invisible max-sm:translate-y-full max-sm:opacity-100"
        }`;
    const panelInner =
        "-mx-1 min-h-0 overflow-hidden px-1 max-sm:absolute max-sm:bg-black z-50 max-sm:-top-30 max-sm:inset-x-0 max-sm:mx-0 max-sm:max-h-[85dvh] max-sm:overflow-y-auto max-sm:rounded-3xl max-sm:border-t max-sm:!bg-card max-sm:px-0 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] max-sm:shadow-2xl";
    const panelBox =
        "mt-3 flex flex-col gap-3 rounded-2xl border bg-muted/30 p-4 max-sm:mt-0 max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:px-5 max-sm:pt-3";
    const chipClass = (active: boolean, compact = false) =>
        `inline-flex max-w-full items-center gap-2 rounded-full border text-sm font-medium transition-all duration-200 sm:hover:-translate-y-0.5 sm:active:scale-95 max-sm:shrink-0 max-sm:snap-start max-sm:border-2 max-sm:font-semibold ${press} max-sm:active:scale-100 disabled:pointer-events-none disabled:opacity-50 ${
            compact ? "h-9 px-3 max-sm:h-11" : "h-10 px-4 max-sm:h-12"
        } ${
            active
                ? "border-primary/60 bg-primary/10 text-foreground shadow-sm"
                : "bg-card text-foreground/80 hover:bg-accent"
        }`;
    const tileClass = (active: boolean) =>
        `flex min-w-0 flex-col items-center gap-0.5 rounded-2xl border-2 px-1 py-2.5 text-center transition-all duration-200 ${press} disabled:pointer-events-none disabled:opacity-40 ${
            active ? "border-primary/60 bg-primary/10" : "bg-card hover:bg-accent"
        }`;
    const chevronClass = (open: boolean) =>
        `size-3.5 shrink-0 transition-transform duration-300 ${open ? "rotate-180" : ""}`;
    const alertClass =
        "mn-fade-up mb-6 rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive max-sm:mb-3";
    const warnClass =
        "mn-fade-up mt-6 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-50 p-3 text-sm text-amber-950 max-sm:mt-3 dark:bg-amber-950 dark:text-amber-50";
    const haloScale = 1 + inputLevel * 0.55;
    const doneButtonClass =
        "rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground shadow-[0_3px_0_0_rgb(0_0_0/0.25)] transition-all active:translate-y-[2px] active:shadow-[0_1px_0_0_rgb(0_0_0/0.25)]";

    // Phone-only header for a bottom sheet: grabber, title, Done.
    const sheetHeader = (title: string, onDone: () => void) => (
        <div className="sm:hidden">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-muted-foreground/30" />
            <div className="mb-1 flex items-center justify-between">
                <p className="text-lg font-extrabold">{title}</p>
                <button type="button" onClick={onDone} className={doneButtonClass}>
                    Done
                </button>
            </div>
        </div>
    );

    return (
        // FIX: removed the forced phone min-height (calc(100dvh - 8.5rem)) and the
        // flex-col stretch. They guessed the height of the app shell, so the page
        // was always taller than the screen and the record card was stretched to
        // fill it, leaving empty space and a scrollbar. The page now sizes to its
        // content.
        <div
            ref={rootRef}
            className="mn-root mx-auto max-w-3xl p-4 py-4 max-sm:pb-3 sm:p-8"
        >
            <style>{`
        @keyframes mn-fade-up{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
        @keyframes mn-pop{0%{opacity:0;transform:scale(.5) rotate(-12deg)}60%{opacity:1;transform:scale(1.18)}100%{opacity:1;transform:none}}
        @keyframes mn-breathe{0%,100%{opacity:.45;transform:scale(1)}50%{opacity:0;transform:scale(1.22)}}
        @keyframes mn-ripple{0%{opacity:.4;transform:scale(1)}100%{opacity:0;transform:scale(1.75)}}
        @keyframes mn-ready{0%{box-shadow:0 0 0 0 color-mix(in srgb,currentColor 45%,transparent)}100%{box-shadow:0 0 0 14px color-mix(in srgb,currentColor 0%,transparent)}}
        @keyframes mn-sheen{0%{transform:translateX(-100%)}100%{transform:translateX(200%)}}
        .mn-fade-up{animation:mn-fade-up .45s cubic-bezier(.22,1,.36,1) both}
        @media (min-width:640px){.mn-fade-up-sm{animation:mn-fade-up .45s cubic-bezier(.22,1,.36,1) both}}
        .mn-pop{animation:mn-pop .4s cubic-bezier(.34,1.56,.64,1) both}
        .mn-breathe{animation:mn-breathe 2.8s ease-in-out infinite}
        .mn-ripple{animation:mn-ripple 2.4s ease-out infinite}
        .mn-ready{animation:mn-ready .9s ease-out 2}
        .mn-sheen::after{content:"";position:absolute;inset:0;width:40%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent);animation:mn-sheen 1.8s ease-in-out infinite}
        @media (prefers-reduced-motion: reduce){
          .mn-root *,.mn-root *::before,.mn-root *::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}
        }
      `}</style>

            {/* Phone only: dims the page behind any open bottom sheet */}
            <div
                aria-hidden="true"
                onClick={closeSheets}
                className={`sticky top-0 left-0 inset-0 z-40 bg-black/50 backdrop-blur-[2px] transition-opacity duration-300 sm:hidden ${
                    sheetOpen ? "visible opacity-100" : "invisible opacity-0"
                }`}
            />

            <div className="mn-fade-up max-sm:sr-only">
                <PageHeader
                    title="Record a conversation"
                    description="Just talk. You’ll review the transcript before anything is processed."
                />
            </div>
            {(!clerkConfigured || !assemblyConfigured) && <p role="status" className="mb-4 rounded-xl border border-amber-500/30 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-50">{!clerkConfigured && <span>Authentication key not set. </span>}{!assemblyConfigured && <span>AssemblyAI key not set. </span>}Recording is unavailable until these keys are configured.</p>}
            {!geminiConfigured && <p role="status" className="mb-4 rounded-xl border p-3 text-sm">Google API key not set. AI processing is disabled.</p>}

            {!consent && (
                <div className="mn-fade-up mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-muted/40 p-4 max-sm:mb-3 max-sm:flex-nowrap max-sm:p-3">
                    <p className="text-sm">Tell everyone they’re being recorded.</p>
                    <Button
                        variant="outline"
                        className="shrink-0 transition-transform active:scale-95 max-sm:h-10 max-sm:rounded-xl max-sm:border-2 max-sm:font-bold"
                        onClick={() => {
                            tap();
                            sessionStorage.setItem("manan-consent-shown", "1");
                            setConsent(true);
                        }}
                    >
                        I understand
                    </Button>
                </div>
            )}
            {restoredExpiredDraft && (
                <p
                    role="status"
                    className="mn-fade-up mb-4 rounded-xl border border-amber-500/40 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-50"
                >
                    {text
                        ? "Your session expired. Your transcript draft was restored. Sign in to continue."
                        : "Your session expired. Sign in to continue."}
                </p>
            )}

            {/* Recorder stage */}
            {/* FIX: no more flex-1 stretch on phones, and the Card's default vertical
          padding/gap is zeroed on phones so CardContent's own padding is the
          only spacing around the content. */}
            <Card
                className={`mn-fade-up rounded-3xl transition-colors duration-500 max-sm:gap-0 max-sm:py-0 sm:relative ${
                    deviceOpen ? "sm:z-50" : ""
                } ${
                    recording
                        ? "max-sm:border-destructive/30 max-sm:bg-destructive/5"
                        : ""
                }`}
                style={{ animationDelay: "80ms" }}
            >
                <CardContent className="flex flex-col p-4 sm:p-7">
                    {/* Phone: four compact tiles in one row, no scrolling */}
                    <div className="mb-2 grid grid-cols-4 gap-2 sm:hidden">
                        <button
                            type="button"
                            className={tileClass(openPanel === "languages")}
                            onClick={() => togglePanel("languages")}
                            disabled={capabilities.isPending || recording}
                            aria-label={`Spoken languages: ${shortLanguage}`}
                        >
                            <Globe className="size-5" />
                            <span className="text-xs font-bold">Language</span>
                            <span className="w-full truncate text-[11px] text-muted-foreground">
                                {shortLanguage}
                            </span>
                        </button>
                        <button
                            type="button"
                            className={tileClass(openPanel === "category")}
                            onClick={() => togglePanel("category")}
                            disabled={recording}
                            aria-label={`Category: ${shortCategory}`}
                        >
                            <FolderOpen className="size-5" />
                            <span className="text-xs font-bold">Category</span>
                            <span className="w-full truncate text-[11px] text-muted-foreground">
                                {shortCategory}
                            </span>
                        </button>
                        <button
                            type="button"
                            className={tileClass(openPanel === "words")}
                            onClick={() => togglePanel("words")}
                            disabled={recording}
                            aria-label={`Words to recognise: ${shortWords}`}
                        >
                            <Plus className="size-5" />
                            <span className="text-xs font-bold">Words</span>
                            <span className="w-full truncate text-[11px] text-muted-foreground">
                                {shortWords}
                            </span>
                        </button>
                        <button
                            type="button"
                            className={tileClass(deviceOpen)}
                            data-device-trigger=""
                            onClick={() => {
                                tap();
                                setDeviceOpen((open) => !open);
                                setOpenPanel(null);
                            }}
                            aria-expanded={deviceOpen}
                            aria-haspopup="menu"
                            aria-label={`Microphone settings: ${shortMic}`}
                        >
                            <Settings className="size-5" />
                            <span className="text-xs font-bold">Mic</span>
                            <span className="w-full truncate text-[11px] text-muted-foreground">
                                {shortMic}
                            </span>
                        </button>
                    </div>

                    {/* Quick settings: collapses away while recording, never removed */}
                    <div className={collapse(!recording)} aria-hidden={recording}>
                        <div className="-mx-1 -my-1 min-h-0 overflow-hidden px-1 py-1">
                            <div className="flex flex-col pb-6 max-sm:pb-0">
                                <div className="hidden flex-wrap gap-2.5 sm:flex">
                                    <button
                                        type="button"
                                        className={chipClass(openPanel === "languages")}
                                        onClick={() => togglePanel("languages")}
                                        disabled={capabilities.isPending}
                                        aria-expanded={openPanel === "languages"}
                                    >
                                        <Globe className="size-4 shrink-0" />
                                        <span className="max-w-[10rem] truncate sm:max-w-xs ">
                                            {languageSummary}
                                        </span>
                                        <ChevronDown
                                            className={chevronClass(
                                                openPanel === "languages",
                                            )}
                                        />
                                    </button>
                                    <button
                                        type="button"
                                        className={chipClass(openPanel === "category")}
                                        onClick={() => togglePanel("category")}
                                        aria-expanded={openPanel === "category"}
                                    >
                                        <FolderOpen className="size-4 shrink-0" />
                                        <span className="truncate">
                                            {categorySummary}
                                        </span>
                                        <ChevronDown
                                            className={chevronClass(
                                                openPanel === "category",
                                            )}
                                        />
                                    </button>
                                    <button
                                        type="button"
                                        className={chipClass(openPanel === "words")}
                                        onClick={() => togglePanel("words")}
                                        aria-expanded={openPanel === "words"}
                                    >
                                        <Plus
                                            className={`size-4 shrink-0 transition-transform duration-300 ${
                                                openPanel === "words" ? "rotate-45" : ""
                                            }`}
                                        />
                                        <span className="truncate">{wordsSummary}</span>
                                    </button>
                                </div>

                                {/* Languages panel */}
                                <div
                                    className={panelWrap(openPanel === "languages")}
                                    aria-hidden={openPanel !== "languages"}
                                >
                                    <div
                                        className={`max-sm:fixed max-sm:left-0 max-sm:-top-12 max-sm:p-2 max-sm:bottom-auto bottom-10 z-40 flex max-h-[85dvh] flex-col gap-3 overflow-y-auto rounded-3xl bg-popover p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-popover-foreground transition-all duration-300 ease-out sm:-mx-1 sm:min-h-0 sm:overflow-hidden sm:px-1 sm:z-50 ${
                                            openPanel === "languages"
                                                ? "visible translate-y-0 opacity-100"
                                                : "invisible opacity-0 max-sm:translate-y-full max-sm:opacity-100"
                                        }`}
                                    >
                                        <div className={panelBox}>
                                            {sheetHeader("Spoken languages", () =>
                                                setOpenPanel(null),
                                            )}
                                            <input
                                                type="text"
                                                value={languageSearch}
                                                onChange={(event) =>
                                                    setLanguageSearch(event.target.value)
                                                }
                                                placeholder="Search languages"
                                                aria-label="Search spoken languages"
                                                className="h-10 w-full rounded-lg border bg-background px-3 text-sm transition-shadow focus:shadow-md max-sm:h-12 max-sm:rounded-xl max-sm:border-2 max-sm:text-base"
                                            />
                                            <div
                                                role="group"
                                                aria-label="Spoken languages"
                                                className="flex max-h-56 flex-wrap gap-2 overflow-y-auto p-1 pr-2 max-sm:max-h-[40dvh]"
                                            >
                                                {filteredLanguages.map((code) => {
                                                    const active =
                                                        selectedLanguages.includes(code);
                                                    const live =
                                                        capabilities.data?.streamingLanguages.includes(
                                                            code,
                                                        );
                                                    return (
                                                        <button
                                                            key={code}
                                                            type="button"
                                                            aria-pressed={active}
                                                            onClick={() =>
                                                                toggleLanguage(code)
                                                            }
                                                            className={chipClass(
                                                                active,
                                                                true,
                                                            )}
                                                        >
                                                            {active && (
                                                                <Check className="mn-pop size-3.5" />
                                                            )}
                                                            {languageName(code)}
                                                            <span
                                                                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                                                                    live
                                                                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                                                        : "bg-muted text-muted-foreground"
                                                                }`}
                                                            >
                                                                {live ? "Live" : "After"}
                                                            </span>
                                                        </button>
                                                    );
                                                })}
                                                {filteredLanguages.length === 0 && (
                                                    <p className="mn-fade-up text-sm text-muted-foreground">
                                                        No languages match your search.
                                                    </p>
                                                )}
                                            </div>
                                            <p className="text-xs text-muted-foreground">
                                                Pick more than one if people switch
                                                languages. Leave empty to auto-detect.
                                                “Live” gets captions as you speak, “After”
                                                transcribes once you stop.
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {/* Category panel */}
                                <div
                                    className={panelWrap(openPanel === "category")}
                                    aria-hidden={openPanel !== "category"}
                                >
                                    <div
                                         className={`max-sm:fixed max-sm:left-0 max-sm:p-2 max-sm:-bottom-140 bottom-10 z-40 flex max-sm:h-[35dvh] max-h-[85dvh] max-sm:w-full flex-col gap-3 overflow-y-auto rounded-3xl bg-popover p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-popover-foreground sm:-my-10 transition-all duration-300 ease-out sm:-mx-1 sm:min-h-0 sm:overflow-hidden sm:px-1 sm:z-50 ${
                                            openPanel === "category"
                                                ? "visible translate-y-0 opacity-100"
                                                : "invisible opacity-0 max-sm:translate-y-full max-sm:opacity-100"
                                        }`}
                                    >
                                        <div className={panelBox}>
                                            {sheetHeader("Category", () =>
                                                setOpenPanel(null),
                                            )}
                                            <div
                                                role="radiogroup"
                                                aria-label="Conversation category"
                                                className="flex flex-wrap gap-2 max-sm:p-1"
                                            >
                                                {CATEGORY_OPTIONS.map((option) => (
                                                    <button
                                                        key={option.value || "auto"}
                                                        type="button"
                                                        role="radio"
                                                        aria-checked={
                                                            categoryOverride ===
                                                            option.value
                                                        }
                                                        onClick={() => {
                                                            tap();
                                                            setCategoryOverride(
                                                                option.value,
                                                            );
                                                            setOpenPanel(null);
                                                        }}
                                                        className={chipClass(
                                                            categoryOverride ===
                                                                option.value,
                                                            true,
                                                        )}
                                                    >
                                                        {categoryOverride ===
                                                            option.value && (
                                                            <Check className="mn-pop size-3.5" />
                                                        )}
                                                        {option.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Words panel */}
                                <div
                                    className={panelWrap(openPanel === "words")}
                                    aria-hidden={openPanel !== "words"}
                                >
                                    <div
                                        className={`max-sm:fixed max-sm:left-0 max-sm:p-2 max-sm:-bottom-140 bottom-10 z-40 flex max-sm:h-[40dvh] max-h-[85dvh] max-sm:w-full flex-col gap-3 overflow-y-auto rounded-3xl bg-popover p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-popover-foreground sm:-my-10 transition-all duration-300 ease-out sm:-mx-1 sm:min-h-0 sm:overflow-hidden sm:px-1 sm:z-50 ${
                                            openPanel === "words"
                                                ? "visible translate-y-0 opacity-100"
                                                : "invisible opacity-0 max-sm:translate-y-full max-sm:opacity-100"
                                        }`}
                                    >
                                        <div className={`${panelBox} gap-2`}>
                                            {sheetHeader("Words to recognise", () =>
                                                setOpenPanel(null),
                                            )}
                                            <label
                                                htmlFor="keyterms"
                                                className="text-sm font-medium"
                                            >
                                                Words to recognise{" "}
                                                <span className="font-normal text-muted-foreground">
                                                    (optional)
                                                </span>
                                            </label>
                                            <Textarea
                                                id="keyterms"
                                                value={keytermsText}
                                                onChange={(event) =>
                                                    setKeytermsText(event.target.value)
                                                }
                                                disabled={recording || !keytermsSupported}
                                                rows={7}
                                                maxLength={5000}
                                                className="max-sm:rounded-xl max-sm:border-2 max-sm:text-base"
                                                placeholder="Names, medicines, or subject terms, separated by commas"
                                            />
                                            <span className="text-xs text-muted-foreground">
                                                {keyterms.length}/{maxKeyterms} terms ·
                                                max {maxKeytermLength} characters each
                                            </span>
                                            {tooLongKeyterms && (
                                                <span className="mn-fade-up text-xs text-destructive">
                                                    Remove terms longer than{" "}
                                                    {maxKeytermLength} characters.
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Permission problems stay visible: they block recording */}
                    {permissionState === "denied" && (
                        <p role="alert" className={alertClass}>
                            Microphone access is blocked. Allow it in this site’s browser
                            permissions, then try again.
                        </p>
                    )}
                    {permissionState === "no-device" && (
                        <p role="alert" className={alertClass}>
                            No microphone was found. Connect a microphone and try again.
                        </p>
                    )}
                    {permissionState === "unsupported" && (
                        <p role="alert" className={alertClass}>
                            This browser cannot record audio here. Open Manan on a
                            supported browser over HTTPS.
                        </p>
                    )}

                    {/* Big mic + cog */}
                    {/* FIX: no flex-1 / justify-center on phones, so the mic block hugs its
              content instead of absorbing leftover screen height. */}
                    <div className="flex flex-col items-center gap-4 py-2 max-sm:gap-3 max-sm:py-3">
                        <div className="flex items-center justify-center gap-4 sm:gap-6">
                            <div className="size-12 max-sm:hidden" aria-hidden="true" />

                            <div className="relative flex size-28 items-center justify-center sm:size-28">
                                {/* Idle: soft breathing glow invites a tap */}
                                {!recording && micReady && (
                                    <span className="mn-breathe absolute inset-3 rounded-full bg-primary/25 sm:inset-2" />
                                )}
                                {/* Recording: halo reacts to the live input level */}
                                {recording && (
                                    <>
                                        <span className="mn-ripple absolute inset-3 rounded-full bg-destructive/25 sm:inset-2" />
                                        <span
                                            className="mn-ripple absolute inset-3 rounded-full bg-destructive/20 sm:inset-2"
                                            style={{ animationDelay: "1.2s" }}
                                        />
                                        <span
                                            className="absolute inset-2 rounded-full bg-destructive/15 transition-transform duration-100 ease-linear sm:inset-1"
                                            style={{ transform: `scale(${haloScale})` }}
                                        />
                                    </>
                                )}
                                {recording ? (
                                    <Button
                                        variant="destructive"
                                        size="icon"
                                        className="relative size-24 rounded-full shadow-lg transition-[transform,box-shadow] duration-150 max-sm:shadow-[0_8px_0_0_rgb(0_0_0/0.3)] max-sm:active:translate-y-[6px] max-sm:active:shadow-[0_2px_0_0_rgb(0_0_0/0.3)] sm:size-24 sm:hover:scale-105 sm:active:scale-95"
                                        onClick={() => {
                                            tap();
                                            void stop();
                                        }}
                                        aria-label="Stop recording"
                                    >
                                        <Square className="mn-pop size-10 sm:size-8" />
                                    </Button>
                                ) : (
                                    <Button
                                        size="icon"
                                        className="relative size-24 rounded-full shadow-lg transition-[transform,box-shadow] duration-150 max-sm:shadow-[0_8px_0_0_rgb(0_0_0/0.3)] max-sm:active:translate-y-[6px] max-sm:active:shadow-[0_2px_0_0_rgb(0_0_0/0.3)] sm:size-24 sm:hover:scale-105 sm:active:scale-95"
                                        onClick={() => {
                                            tap();
                                            void start();
                                        }}
                                        disabled={!micReady}
                                        title={!clerkConfigured ? "Authentication key not set" : !assemblyConfigured ? "AssemblyAI key not set" : undefined}
                                        aria-label="Start recording"
                                    >
                                        <Mic className="mn-pop size-10" />
                                    </Button>
                                )}
                            </div>

                            <div className="relative" ref={deviceMenuRef}>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    className="group size-12 rounded-full transition-all duration-200 max-sm:hidden sm:hover:scale-105 sm:active:scale-95"
                                    data-device-trigger=""
                                    onClick={() => {
                                        tap();
                                        setDeviceOpen((open) => !open);
                                        setOpenPanel(null);
                                    }}
                                    aria-label="Microphone settings"
                                    aria-expanded={deviceOpen}
                                    aria-haspopup="menu"
                                >
                                    <Settings
                                        className={`size-5 transition-transform duration-500 ${
                                            deviceOpen
                                                ? "rotate-90"
                                                : "group-hover:rotate-45"
                                        }`}
                                    />
                                </Button>
                                <div
                                    role="menu"
                                    aria-hidden={!deviceOpen}
                                    className={`fixed max-sm:left-0 max-sm:top-40 bottom-10 z-40 flex max-h-[85dvh] flex-col gap-3 overflow-y-auto rounded-3xl border-t bg-popover p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-popover-foreground shadow-2xl transition-all duration-300 ease-out max-sm:bottom-auto sm:absolute sm:inset-x-auto sm:bottom-auto sm:top-20 sm:-right-50 sm:z-40 sm:max-h-none sm:w-80 sm:origin-top-right sm:overflow-visible sm:rounded-2xl sm:border sm:p-4 sm:pb-4 sm:shadow-xl sm:duration-200 ${
                                        deviceOpen
                                            ? "visible translate-y-0 opacity-100 sm:scale-100"
                                            : "invisible opacity-0 max-sm:translate-y-full max-sm:opacity-100 sm:translate-y-0 sm:scale-95"
                                    }`}
                                >
                                    {sheetHeader("Microphone", () =>
                                        setDeviceOpen(false),
                                    )}
                                    <p className="hidden text-sm font-semibold sm:block">
                                        Microphone
                                    </p>
                                    <div className="flex flex-col gap-1">
                                        <button
                                            type="button"
                                            role="menuitemradio"
                                            aria-checked={selectedDeviceId === "default"}
                                            onClick={() => {
                                                tap();
                                                void changeInputDevice("default");
                                            }}
                                            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors hover:bg-accent active:scale-[0.98] max-sm:rounded-xl max-sm:py-3.5 max-sm:text-base ${
                                                selectedDeviceId === "default"
                                                    ? "bg-accent"
                                                    : ""
                                            }`}
                                        >
                                            <span
                                                className={`size-2.5 shrink-0 rounded-full border-2 transition-all duration-200 ${
                                                    selectedDeviceId === "default"
                                                        ? "scale-110 border-primary bg-primary"
                                                        : "border-muted-foreground"
                                                }`}
                                            />
                                            System default
                                        </button>
                                        {audioInputs
                                            .filter(
                                                (device) =>
                                                    device.deviceId &&
                                                    device.deviceId !== "default",
                                            )
                                            .map((device, index) => (
                                                <button
                                                    key={device.deviceId}
                                                    type="button"
                                                    role="menuitemradio"
                                                    aria-checked={
                                                        selectedDeviceId ===
                                                        device.deviceId
                                                    }
                                                    onClick={() => {
                                                        tap();
                                                        void changeInputDevice(
                                                            device.deviceId,
                                                        );
                                                    }}
                                                    className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors hover:bg-accent active:scale-[0.98] max-sm:rounded-xl max-sm:py-3.5 max-sm:text-base ${
                                                        selectedDeviceId ===
                                                        device.deviceId
                                                            ? "bg-accent"
                                                            : ""
                                                    }`}
                                                >
                                                    <span
                                                        className={`size-2.5 shrink-0 rounded-full border-2 transition-all duration-200 ${
                                                            selectedDeviceId ===
                                                            device.deviceId
                                                                ? "scale-110 border-primary bg-primary"
                                                                : "border-muted-foreground"
                                                        }`}
                                                    />
                                                    {device.label ||
                                                        `Microphone ${index + 1}`}
                                                </button>
                                            ))}
                                    </div>
                                    {permissionState === "prompt" && (
                                        <p className="border-t pt-3 text-xs text-muted-foreground">
                                            Allow microphone access when your browser
                                            asks. Recording requires HTTPS or localhost.
                                        </p>
                                    )}
                                    <p className="border-t pt-3 text-xs text-muted-foreground">
                                        {capabilities.isPending
                                            ? "Checking transcription support…"
                                            : (capabilities.data?.streamingModel ??
                                              "Live captions")}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div
                            key={recording ? "rec" : recordedAudio ? "ready" : "idle"}
                            className="mn-fade-up flex min-h-14 flex-col items-center gap-1.5 text-center max-sm:min-h-0"
                        >
                            {recording ? (
                                <>
                                    <p className="flex items-center gap-2 text-base font-semibold text-destructive max-sm:flex-wrap max-sm:justify-center max-sm:text-xl max-sm:font-extrabold">
                                        <span className="relative flex size-2.5">
                                            <span className="mn-ripple absolute inline-flex size-full rounded-full bg-destructive" />
                                            <span className="relative inline-flex size-2.5 rounded-full bg-destructive" />
                                        </span>
                                        Listening…
                                        <span className="font-normal tabular-nums text-muted-foreground max-sm:block max-sm:w-full max-sm:text-4xl max-sm:font-extrabold max-sm:text-foreground">
                                            {timer}
                                        </span>
                                    </p>
                                    <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground transition-colors">
                                        {needsBatch
                                            ? "Recording on device"
                                            : connectionStatus === "reconnecting"
                                              ? "Reconnecting…"
                                              : connectionStatus === "connected"
                                                ? "Connected"
                                                : "Connecting…"}
                                    </span>
                                </>
                            ) : (
                                <p className="text-base font-semibold max-sm:text-xl max-sm:font-extrabold">
                                    {recordedAudio
                                        ? `Recording ready · ${timer}`
                                        : "Tap to start"}
                                </p>
                            )}
                            <p
                                className="flex items-center gap-2 text-xs text-muted-foreground"
                                aria-live="polite"
                            >
                                <span
                                    className={`size-1.5 shrink-0 rounded-full transition-colors duration-500 ${
                                        capabilities.isPending
                                            ? "animate-pulse bg-muted-foreground"
                                            : needsBatch
                                              ? "bg-amber-500"
                                              : "bg-emerald-500"
                                    }`}
                                />
                                {capabilities.isPending ? (
                                    "Checking transcription support…"
                                ) : (
                                    <>
                                        <span className="sm:hidden">
                                            {needsBatch
                                                ? "Transcribed after you stop"
                                                : "Live captions on"}
                                        </span>
                                        <span className="hidden sm:inline">
                                            {modeNotice}
                                        </span>
                                    </>
                                )}
                            </p>
                            {!consent && (
                                <p className="text-xs text-muted-foreground">
                                    Confirm the recording notice to enable your
                                    microphone.
                                </p>
                            )}
                            {recording && (
                                <p className="text-xs text-muted-foreground max-sm:hidden">
                                    Tap stop when you’re done.
                                </p>
                            )}
                        </div>

                        {/* Level-driven waveform */}
                        {/* FIX: while idle this was an invisible zero-height box, but it still
                took a flex gap, leaving an empty strip under the status text on
                phones. It is now removed from layout on phones until recording. */}
                        <div
                            className={`flex items-center justify-center gap-1 transition-all duration-300 ${
                                recording
                                    ? "visible h-8 opacity-100 max-sm:h-10"
                                    : "invisible h-0 opacity-0 max-sm:hidden"
                            }`}
                            aria-hidden="true"
                        >
                            {WAVE_WEIGHTS.map((weight, index) => (
                                <span
                                    key={index}
                                    className="w-1 rounded-full bg-destructive/80 transition-[height] duration-100 ease-out max-sm:w-1.5"
                                    style={{
                                        height: `${Math.min(100, 14 + Math.round(inputLevel * 100 * weight))}%`,
                                    }}
                                />
                            ))}
                        </div>
                    </div>

                    {recording && (
                        <div
                            role="meter"
                            aria-label="Microphone input level"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.round(inputLevel * 100)}
                            className="mn-fade-up mx-auto mt-6 w-full max-w-sm max-sm:sr-only"
                        >
                            <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                                <Volume2 className="size-3.5" />
                                Microphone level
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-muted max-sm:h-3">
                                <div
                                    className="h-full rounded-full bg-primary transition-[width] duration-100"
                                    style={{ width: `${Math.round(inputLevel * 100)}%` }}
                                />
                            </div>
                        </div>
                    )}
                    {recording && qualityWarning && (
                        <p role="status" className={warnClass}>
                            <AlertTriangle className="size-4 shrink-0" />
                            Audio may be too quiet or noisy. Move closer to the microphone
                            and speak clearly.
                        </p>
                    )}
                    {backgroundedDuringRecording && (
                        <p
                            role="status"
                            className="mn-fade-up mt-6 rounded-xl border bg-muted p-3 text-sm max-sm:mt-3"
                        >
                            Your tab was in the background while recording. Check that the
                            transcript continued when you return.
                        </p>
                    )}

                    {recordedAudio && (
                        <div className="mn-fade-up mt-6 rounded-2xl border bg-muted/30 p-4 max-sm:mt-3 max-sm:p-3">
                            <p className="mb-3 text-sm max-sm:mb-2 max-sm:text-xs">
                                <span className="sm:hidden">
                                    Audio stays in memory and is sent to AssemblyAI only
                                    when you transcribe. Manan doesn’t store it.
                                </span>
                                <span className="hidden sm:inline">
                                    Audio stays in memory. It is sent to AssemblyAI only
                                    when you choose transcription or improve accuracy;
                                    Manan doesn’t store the audio.
                                </span>
                            </p>
                            <div className="flex flex-wrap gap-2 max-sm:flex-nowrap">
                                <Button
                                    className={`transition-all active:scale-95 max-sm:h-11 max-sm:flex-1 max-sm:rounded-2xl max-sm:text-sm max-sm:font-bold max-sm:active:scale-100 ${press}`}
                                    onClick={() => void transcribeRecordedAudio()}
                                    disabled={transcribing}
                                >
                                    {transcribing && (
                                        <LoaderCircle className="size-4 animate-spin" />
                                    )}
                                    {transcribing
                                        ? `Transcribing · ${batch.status}`
                                        : text
                                          ? "Improve accuracy"
                                          : "Transcribe recording"}
                                </Button>
                                {originalTranscript && (
                                    <Button
                                        variant="outline"
                                        className="mn-pop transition-transform active:scale-95 max-sm:h-11 max-sm:flex-1 max-sm:rounded-2xl max-sm:border-2 max-sm:text-sm max-sm:font-bold"
                                        onClick={revertRefinement}
                                        disabled={transcribing}
                                    >
                                        Revert
                                    </Button>
                                )}
                            </div>
                        </div>
                    )}
                    {batch.error && (
                        <p
                            role="alert"
                            className="mn-fade-up mt-6 text-sm text-destructive max-sm:mt-3"
                        >
                            {batch.error}
                        </p>
                    )}
                </CardContent>
            </Card>

            {/* Phone: compact live preview. Tap to open the full editor. */}
            <button
                type="button"
                onClick={() => {
                    tap();
                    setReviewOpen(true);
                }}
                className="mt-3 w-full rounded-2xl border bg-card p-4 text-left transition-transform active:scale-[0.99] sm:hidden"
                aria-label="Review and edit transcript"
            >
                <span className="flex items-center justify-between">
                    <span className="text-base font-extrabold">Transcript</span>
                    <span className="flex items-center gap-0.5 text-xs font-semibold text-primary">
                        Review &amp; edit
                        <ChevronRight className="size-4" />
                    </span>
                </span>
                <span className="mt-1.5 line-clamp-2 block min-h-10 text-sm text-muted-foreground">
                    {previewText || "Your words will appear here as you speak."}
                </span>
            </button>

            {/* Phone: progress + main action, always in reach */}
            <div
                className={`relative mt-3 flex flex-col gap-2 sm:hidden ${recording || openPanel || deviceOpen ? "hidden" : ""}`}
            >
                <div className="flex items-center gap-3">
                    <div
                        role="progressbar"
                        aria-label="Words captured"
                        aria-valuemin={0}
                        aria-valuemax={minWords}
                        aria-valuenow={Math.min(wordTotal, minWords)}
                        className="h-3 flex-1 overflow-hidden rounded-full bg-muted"
                    >
                        <div
                            className={`h-full rounded-full transition-[width,background-color] duration-500 ease-out ${
                                enoughWords ? "bg-emerald-500" : "bg-primary"
                            }`}
                            style={{ width: `${wordProgress}%` }}
                        />
                    </div>
                    <span className="text-sm font-bold tabular-nums">
                        {Math.min(wordTotal, minWords)}/{minWords}
                    </span>
                </div>
                <span
                    key={enoughWords ? "ready" : "waiting"}
                    className={`relative inline-flex w-full rounded-2xl text-primary ${
                        enoughWords ? "mn-ready" : ""
                    }`}
                >
                    <Button
                        className={`z-0 h-14 w-full rounded-2xl text-base font-bold transition-all duration-300 active:scale-100 ${
                            canProcess ? press : ""
                        }`}
                        onClick={() => {
                            tap();
                            void process();
                        }}
                        disabled={!canProcess}
                    >
                        {busy && <LoaderCircle className="size-4 animate-spin" />}
                        {enoughWords
                            ? "Process conversation"
                            : `Capture at least ${minWords} words`}
                    </Button>
                </span>
            </div>

            {/* Transcript (inline card on desktop, full-screen sheet on phones) */}
            <Card
                className={`mn-fade-up-sm mt-5 rounded-3xl max-sm:fixed max-sm:inset-0 max-sm:z-[60] max-sm:mt-0 max-sm:overflow-y-auto max-sm:rounded-none max-sm:border-0 max-sm:transition-[transform,visibility] max-sm:duration-300 max-sm:ease-out ${
                    reviewOpen
                        ? "max-sm:translate-y-0"
                        : "max-sm:invisible max-sm:translate-y-full"
                }`}
                style={{ animationDelay: "160ms" }}
            >
                <CardContent className="flex flex-col gap-3 p-4 max-sm:min-h-full sm:p-7">
                    <div className="flex items-center justify-between gap-x-3 gap-y-1">
                        <label
                            className="text-sm font-semibold max-sm:text-xl max-sm:font-extrabold"
                            htmlFor="transcript"
                        >
                            Transcript
                        </label>
                        <p className="hidden text-xs tabular-nums text-muted-foreground sm:block">
                            {wordTotal} words · {segments.length} timed segments
                            {detectedLanguage
                                ? ` · ${languageName(detectedLanguage)}`
                                : ""}
                        </p>
                        <button
                            type="button"
                            onClick={() => setReviewOpen(false)}
                            className={`${doneButtonClass} sm:hidden`}
                        >
                            Done
                        </button>
                    </div>
                    <p className="text-xs tabular-nums text-muted-foreground sm:hidden">
                        {wordTotal} words · {segments.length} timed segments
                        {detectedLanguage ? ` · ${languageName(detectedLanguage)}` : ""}
                    </p>
                    {recording && partialText && (
                        <p
                            className="mn-fade-up rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground"
                            aria-live="polite"
                        >
                            <span className="font-medium">Live partial · </span>
                            {partialText}
                        </p>
                    )}
                    {segments.some(
                        (segment) =>
                            segment.confidence !== undefined && segment.confidence < 0.6,
                    ) && (
                        <p className="mn-fade-up rounded-lg bg-amber-100 px-3 py-2 text-xs text-amber-950 dark:bg-amber-950 dark:text-amber-100">
                            Amber-highlighted words have lower transcription confidence.
                            Please review them.
                        </p>
                    )}
                    <TranscriptEditor
                        text={text}
                        segments={segments}
                        language={detectedLanguage}
                        onChange={(value) => {
                            setText(value);
                            setSegments([]);
                            sessionStorage.setItem("manan-transcript-draft", value);
                        }}
                    />
                    {/* On phones this bar stays pinned to the bottom while you review */}
                    <div className="mt-2 flex flex-wrap items-center gap-4 border-t pt-4 max-sm:sticky max-sm:bottom-[max(0.75rem,env(safe-area-inset-bottom))] max-sm:z-0 max-sm:mt-3 max-sm:flex-col max-sm:items-stretch max-sm:gap-3 max-sm:rounded-2xl max-sm:border max-sm:bg-card/95 max-sm:p-3 max-sm:shadow-lg max-sm:backdrop-blur">
                        <div className="flex min-w-40 flex-1 flex-col gap-2">
                            <div
                                role="progressbar"
                                aria-label="Words captured"
                                aria-valuemin={0}
                                aria-valuemax={minWords}
                                aria-valuenow={Math.min(wordTotal, minWords)}
                                className="relative h-1.5 overflow-hidden rounded-full bg-muted max-sm:h-3"
                            >
                                <div
                                    className={`relative h-full overflow-hidden rounded-full transition-[width,background-color] duration-500 ease-out ${
                                        enoughWords ? "bg-emerald-500" : "bg-primary"
                                    } ${recording && !enoughWords ? "mn-sheen" : ""}`}
                                    style={{ width: `${wordProgress}%` }}
                                />
                            </div>
                            <p className="text-xs text-muted-foreground max-sm:text-sm max-sm:font-semibold">
                                {enoughWords
                                    ? "Ready when you are"
                                    : `${wordTotal} of ${minWords} words. Capture at least ${minWords} words to continue.`}
                            </p>
                        </div>
                        <span
                            key={enoughWords ? "ready" : "waiting"}
                            className={`inline-flex w-full rounded-md text-primary max-sm:rounded-2xl sm:w-auto ${
                                enoughWords ? "mn-ready" : ""
                            }`}
                        >
                            <Button
                                className={`w-full transition-all duration-300 active:scale-95 max-sm:h-14 max-sm:rounded-2xl max-sm:text-base max-sm:font-bold max-sm:active:scale-100 sm:w-auto ${
                                    canProcess ? press : ""
                                }`}
                                onClick={() => {
                                    tap();
                                    void process();
                                }}
                                disabled={!canProcess}
                            >
                                {busy && <LoaderCircle className="size-4 animate-spin" />}
                                {enoughWords
                                    ? "Process conversation"
                                    : `Capture at least ${minWords} words`}
                            </Button>
                        </span>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
