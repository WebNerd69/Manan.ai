"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth, useUser, SignInButton, UserButton } from "@clerk/nextjs";
import { io, Socket } from "socket.io-client";
import { Activity, ArrowDown, ArrowRight, AudioLines, BookOpen, CalendarDays, Check, ChevronDown, CircleHelp, Clock3, Command, FileText, Headphones, MessageCircle, Mic, MicOff, MoreHorizontal, Plus, Search, Send, Settings2, ShieldCheck, Sparkles, Square, TriangleAlert, Upload, Waves, X } from "lucide-react";

type Category = "Classroom" | "Work Meeting" | "Brainstorming" | "Day-to-Day";
type Integration = { mongodb: boolean; redis: boolean; llm: boolean; wispr: boolean; langcache: boolean; tavily: boolean; calendar: boolean };
type Conversation = { _id: string; title: string; category?: Category; language?: string; status?: string; createdAt?: string; output?: string; outputs?: Record<string, string>; transcript?: string; reminders?: Array<{ _id: string; title: string; dueAt?: string; status: string }> };
type Word = { text: string; confidence?: number };
type Progress = { node: string; state: string; retry: number };
type Reminder = { id?: string; title: string; dueAt?: string; status: string };
type ChatMessage = { role: string; content: string; citations?: Array<{ conversationId?: string; category?: string }> };

const categories: Category[] = ["Classroom", "Work Meeting", "Brainstorming", "Day-to-Day"];
const categoryInfo: Record<Category, { icon: string; color: string; label: string; desc: string }> = {
  Classroom: { icon: "✳", color: "lilac", label: "Classroom", desc: "Lectures, lessons & study notes" },
  "Work Meeting": { icon: "↗", color: "blue", label: "Work meeting", desc: "Decisions, owners & follow-ups" },
  Brainstorming: { icon: "✧", color: "yellow", label: "Brainstorm", desc: "Ideas, research & next moves" },
  "Day-to-Day": { icon: "⌂", color: "green", label: "Day to day", desc: "Appointments, lists & life admin" },
};
const tabsByCategory: Record<Category, string[]> = {
  Classroom: ["final", "class_overview_gen_agent", "lecture_summary_gen_agent", "formula_derivation_provider_agent", "important_concepts_explainer_agent", "mindmap_gen_agent", "flashcard_gen_agent", "flowchart_gen_agent", "graph_gen_agent", "video_resource_research_agent", "text_resource_research_agent", "summary_synthesizer_agent"],
  "Work Meeting": ["final", "meeting_summarizer_agent", "to_do_list_gen_agent", "tech_researcher_agent"],
  Brainstorming: ["final", "brainstorm_summary_gen_agent", "brainstorm_tech_researcher_agent", "similar_products_researcher_agent", "suggestion_agent"],
  "Day-to-Day": ["final", "doctor_summarizer_agent", "note_taker_agent", "medicine_research_agent", "list_maker_agent"],
};
const names: Record<string, string> = {
  final: "Overview", class_overview_gen_agent: "Class overview", lecture_summary_gen_agent: "Lecture summary", formula_derivation_provider_agent: "Formulas & derivations", important_concepts_explainer_agent: "Key concepts", mindmap_gen_agent: "Mind map", flashcard_gen_agent: "Flashcards", flowchart_gen_agent: "Flowchart", graph_gen_agent: "Graphs", video_resource_research_agent: "Videos", text_resource_research_agent: "Reading", summary_synthesizer_agent: "Quick recap", meeting_summarizer_agent: "Meeting notes", to_do_list_gen_agent: "To‑do list", tech_researcher_agent: "Task research", brainstorm_summary_gen_agent: "Idea summary", brainstorm_tech_researcher_agent: "Tech research", similar_products_researcher_agent: "Similar products", suggestion_agent: "Suggestions", doctor_summarizer_agent: "Appointment", note_taker_agent: "Medicine & tests", medicine_research_agent: "Medicine info", list_maker_agent: "Shopping list",
};
const titles: Record<string, string> = { listener_agent: "Listening", classifier_agent: "Classifying conversation", classroom_context: "Retrieving classroom context", work_meeting_context: "Retrieving meeting context", classroom_agent: "Classroom agent", notes_gen_agent: "Building lecture notes", infographic_generator_agent: "Planning visuals", resource_gatherer_agent: "Finding resources", classroom_important_dates_collector_agent: "Finding class dates", classroom_reminder_setter_agent: "Setting class reminders", work_meeting_important_dates_collector_agent: "Finding meeting deadlines", work_meeting_reminder_setter_agent: "Setting deadline reminders", summary_synthesizer_agent: "Synthesizing lecture recap", work_meeting_agent: "Meeting agent", brainstorming_agent: "Brainstorming agent", day_to_day_agent: "Personal notes agent", day_to_day_classifier_agent: "Routing personal notes", manager_agent: "Reviewing all work", md_merger_context_gen_agent: "Creating your notes" };

function outputName(name: string) { return titles[name] ?? names[name] ?? name.replaceAll("_agent", "").replaceAll("_", " ").replace(/^./, (v) => v.toUpperCase()); }
function timeLabel(date?: string) { if (!date) return "Just now"; return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(new Date(date)); }
function CategoryPill({ category }: { category?: Category }) { if (!category) return null; const item = categoryInfo[category]; return <span className={`category-pill ${item.color}`}><span>{item.icon}</span>{item.label}</span>; }

export default function Home() {
  const { isLoaded, isSignedIn } = useUser();
  const { getToken } = useAuth();
  const [nav, setNav] = useState("Home");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [integrations, setIntegrations] = useState<Integration | null>(null);
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [recording, setRecording] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [language, setLanguage] = useState("English");
  const [detectedLanguage, setDetectedLanguage] = useState("Detecting language");
  const [words, setWords] = useState<Word[]>([]);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [predictedCategory, setPredictedCategory] = useState<Category | null>(null);
  const [overrideCategory, setOverrideCategory] = useState<Category | null>(null);
  const [classifying, setClassifying] = useState(false);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [outputs, setOutputs] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState("final");
  const [processing, setProcessing] = useState(false);
  const [needsReview, setNeedsReview] = useState(false);
  const [editingResult, setEditingResult] = useState(false);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [error, setError] = useState("");
  const [noise, setNoise] = useState(false);
  const [waveLevels, setWaveLevels] = useState<number[]>(Array.from({ length: 68 }, () => 0));
  const [showSettings, setShowSettings] = useState(false);
  const [query, setQuery] = useState("");
  const socketRef = useRef<Socket | null>(null);
  const mediaRef = useRef<{ context: AudioContext; source: MediaStreamAudioSourceNode; processor: ScriptProcessorNode; stream: MediaStream } | null>(null);
  const pendingAudio = useRef<ArrayBuffer[]>([]);
  const sampleQueue = useRef<number[]>([]);
  const noiseSince = useRef<number | null>(null);
  const noiseTagged = useRef(false);
  const noiseCount = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const runRef = useRef<string | null>(null);
  const lastConversationId = useRef<string | null>(null);

  const loadData = useCallback(async () => {
    if (!isSignedIn) return;
    const [conversationResponse, settingsResponse] = await Promise.all([fetch("/api/conversations"), fetch("/api/settings")]);
    const conversationData = await conversationResponse.json().catch(() => ({})); const settingData = await settingsResponse.json().catch(() => ({}));
    if (conversationResponse.ok) setConversations(conversationData.conversations ?? []);
    if (settingsResponse.ok) { setIntegrations(settingData.integrations); setCalendarConnected(Boolean(settingData.calendarConnected)); }
  }, [isSignedIn]);

  useEffect(() => { if (isSignedIn) void loadData(); }, [isSignedIn, loadData]);
  useEffect(() => { if (recording) { timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000); return () => { if (timerRef.current) clearInterval(timerRef.current); }; } if (timerRef.current) clearInterval(timerRef.current); }, [recording]);
  useEffect(() => () => { stopTracks(); socketRef.current?.disconnect(); }, []);

  function stopTracks() {
    const media = mediaRef.current;
    if (media) { media.processor.disconnect(); media.source.disconnect(); media.stream.getTracks().forEach((track) => track.stop()); void media.context.close(); mediaRef.current = null; }
  }
  function formatTime(value: number) { return `${Math.floor(value / 60).toString().padStart(2, "0")}:${(value % 60).toString().padStart(2, "0")}`; }

  async function beginRecording() {
    setError(""); setTranscript(""); setWords([]); setConfidence(null); setPredictedCategory(null); setOverrideCategory(null); setOutputs({}); setProgress([]); setSelected(null); setReminders([]); setSeconds(0); setDetectedLanguage("Detecting language"); noiseCount.current = 0; noiseTagged.current = false; pendingAudio.current = [];
    let localStream: MediaStream | undefined;
    try {
      setConnecting(true);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); localStream = stream;
      const token = await getToken();
      if (!token) throw new Error("Please sign in to start a recording.");
      const socket = io(window.location.origin, { auth: { token }, reconnection: true, reconnectionDelay: 500, reconnectionDelayMax: 4000 });
      socketRef.current = socket;
      const sessionId = crypto.randomUUID(); runRef.current = sessionId;
      socket.on("connect", () => { setReconnecting(false); socket.emit("recording:start", { id: sessionId }); });
      socket.on("disconnect", () => { if (runRef.current === sessionId) setReconnecting(true); });
      socket.on("connect_error", (e) => { setError(e.message === "Unauthorized" ? "Your session expired. Sign in and try again." : "Reconnecting to the live transcript…"); setReconnecting(true); });
      socket.on("recording:ready", () => { setRecording(true); setConnecting(false); setError(""); for (const chunk of pendingAudio.current.splice(0)) socket.emit("audio:chunk", chunk); });
      socket.on("recording:error", (event: { message: string }) => { setError(event.message); setConnecting(false); setRecording(false); stopTracks(); });
      socket.on("transcript:partial", (event: { text?: string; language?: string; confidence?: number; words?: Word[] }) => { if (event.text) setTranscript(`${event.text}${" [inaudible]".repeat(noiseCount.current)}`); if (event.language) setDetectedLanguage(event.language); if (event.words) setWords(event.words); if (typeof event.confidence === "number") setConfidence(event.confidence); });
      socket.on("transcript:final", (event: { text?: string; language?: string; confidence?: number; words?: Word[] }) => { if (event.text) setTranscript(`${event.text}${" [inaudible]".repeat(noiseCount.current)}`); if (event.language) setDetectedLanguage(event.language); if (event.words) setWords(event.words); if (typeof event.confidence === "number") setConfidence(event.confidence); });
      socket.on("recording:provider-closed", () => { if (runRef.current === sessionId) { setRecording(false); stopTracks(); } });
      const waitForSocket = new Promise<void>((resolve, reject) => { const timeout = setTimeout(() => reject(new Error("Couldn't connect to the recording service.")), 12000); socket.once("recording:ready", () => { clearTimeout(timeout); resolve(); }); socket.once("recording:error", (event) => { clearTimeout(timeout); reject(new Error(event.message)); }); });
      await waitForSocket;
      const context = new AudioContext(); const source = context.createMediaStreamSource(stream); const processor = context.createScriptProcessor(4096, 1, 1); const mute = context.createGain(); mute.gain.value = 0;
      processor.onaudioprocess = (event) => {
        const input = event.inputBuffer.getChannelData(0); let rms = 0; for (let i = 0; i < input.length; i++) rms += input[i] * input[i]; rms = Math.sqrt(rms / input.length);
        setWaveLevels((levels) => [...levels.slice(1), Math.min(1, rms * 7)]);
        if (rms < 0.004) { noiseSince.current ??= Date.now(); if (Date.now() - noiseSince.current >= 5000) { setNoise(true); if (!noiseTagged.current) { noiseTagged.current = true; noiseCount.current += 1; setTranscript((value) => value ? `${value} [inaudible]` : "[inaudible]"); } } } else { noiseSince.current = null; noiseTagged.current = false; setNoise(false); }
        const ratio = context.sampleRate / 16000; const size = Math.floor(input.length / ratio); const pcm = new Int16Array(size);
        for (let i = 0; i < size; i++) { const sample = input[Math.floor(i * ratio)]; pcm[i] = Math.max(-1, Math.min(1, sample)) * 0x7fff; }
        sampleQueue.current.push(...pcm);
        while (sampleQueue.current.length >= 4000) {
          const chunkSamples = sampleQueue.current.splice(0, 4000); const chunk = new Int16Array(chunkSamples).buffer;
          if (socket.connected) socket.emit("audio:chunk", chunk); else { pendingAudio.current.push(chunk); if (pendingAudio.current.length > 480) pendingAudio.current.shift(); }
        }
      };
      source.connect(processor); processor.connect(mute); mute.connect(context.destination); mediaRef.current = { context, source, processor, stream };
    } catch (e) { localStream?.getTracks().forEach((track) => track.stop()); setError(e instanceof Error ? e.message : "Microphone could not start. Check the permission and retry."); setConnecting(false); setRecording(false); stopTracks(); socketRef.current?.disconnect(); }
  }

  async function stopRecording() {
    setRecording(false); setConnecting(false); stopTracks();
    if (timerRef.current) clearInterval(timerRef.current);
    setClassifying(true);
    const socket = socketRef.current;
    const finalText = await new Promise<string>((resolve) => {
      if (!socket?.connected) return resolve(transcript);
      const timeout = setTimeout(() => resolve(transcript), 1800);
      socket.once("transcript:final", (event: { text?: string }) => { clearTimeout(timeout); resolve(`${event.text ?? transcript}${" [inaudible]".repeat(noiseCount.current)}`); });
      socket.emit("recording:stop");
    });
    if (finalText) setTranscript(finalText);
    const finalTranscript = finalText.trim();
    if (!finalTranscript) { setClassifying(false); setError("No transcript came through. Check the connection and retry the recording."); return; }
    if (finalTranscript.split(/\s+/).filter(Boolean).length < 30) { setClassifying(false); setError("This transcript is under 30 words. Add more context or retry the recording."); return; }
    try {
      const response = await fetch("/api/classify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ transcript: finalTranscript }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error ?? "Category detection failed");
      setPredictedCategory(result.category); setConfidence(result.confidence);
    } catch (e) { setError(e instanceof Error ? e.message : "Category detection failed"); }
    finally { setClassifying(false); }
  }

  async function processTranscript() {
    const text = transcript.trim();
    if (text.split(/\s+/).filter(Boolean).length < 30) { setError("This transcript is under 30 words. Add more context or retry the recording."); return; }
    if (!overrideCategory && (confidence === null || confidence < 0.6)) { setError("Choose a category before processing this low-confidence transcript."); return; }
    setError(""); setProcessing(true); setProgress([]); setOutputs({}); setActiveTab("final"); setNav("Home");
    try {
      const response = await fetch("/api/runs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ transcript: text, category: overrideCategory ?? undefined, confidence: confidence ?? undefined, language, conversationId: selected?._id || undefined }) });
      if (!response.ok || !response.body) { const data = await response.json().catch(() => ({})); throw new Error(data.error ?? "Could not start processing"); }
      const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = "";
      while (true) {
        const { value, done } = await reader.read(); if (done) break; buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n"); buffer = lines.pop() ?? "";
        for (const line of lines) if (line.trim()) {
          const event = JSON.parse(line) as { type: string; node?: string; state?: string; retry?: number; message?: string; conversationId?: string; category?: Category; confidence?: number; needsReview?: boolean; markdown?: string; outputs?: Record<string, string>; reminders?: Reminder[]; retries?: number };
          if (event.type === "progress" && event.node) setProgress((old) => [...old, { node: event.node!, state: event.state ?? "running", retry: event.retry ?? 0 }]);
          if (event.type === "error") throw new Error(event.message ?? "Processing failed");
          if (event.type === "complete") {
            setOutputs(event.outputs ?? { final: event.markdown ?? "" }); setActiveTab("final"); setNeedsReview(Boolean(event.needsReview)); setReminders(event.reminders ?? []);
            setSelected({ _id: event.conversationId ?? "", title: text.split(/[.!?\n]/)[0].slice(0, 80), category: event.category, language, status: event.needsReview ? "needs_review" : "complete", transcript: text, output: event.markdown });
            setEditingResult(false);
            await loadData(); setNav("Home");
          }
        }
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Processing failed"); }
    finally { setProcessing(false); }
  }

  function openConversation(conversation: Conversation) {
    setSelected(conversation); setTranscript(conversation.transcript ?? ""); setOutputs(conversation.outputs ?? (conversation.output ? { final: conversation.output } : {})); setReminders(conversation.reminders ?? []); setActiveTab("final"); setProgress([]); setNav("Home"); setChatMessages([]); lastConversationId.current = conversation._id;
  }

  async function askChat(event: React.FormEvent) {
    event.preventDefault(); const prompt = chatInput.trim(); if (!prompt || !selected?._id || chatLoading) return;
    setChatInput(""); setChatMessages((current) => [...current, { role: "user", content: prompt }]); setChatLoading(true);
    try { const response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: selected._id, message: prompt }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "Chat failed"); setChatMessages((current) => [...current, { role: "assistant", content: data.answer, citations: data.citations }]); }
    catch (e) { setChatMessages((current) => [...current, { role: "assistant", content: e instanceof Error ? e.message : "Could not answer right now." }]); }
    finally { setChatLoading(false); }
  }

  async function undoReminder(reminder: Reminder) {
    if (!reminder.id) return;
    const response = await fetch(`/api/reminders/${reminder.id}`, { method: "DELETE" });
    if (response.ok) setReminders((list) => list.filter((item) => item.id !== reminder.id));
  }

  function correctWord(word: string) { const replacement = window.prompt(`Correct “${word}”`, word); if (replacement && replacement !== word) setTranscript((current) => current.replace(word, replacement)); }
  const activeCategory = overrideCategory ?? selected?.category ?? predictedCategory;
  const verified = [...new Set(transcript.match(/\b(?:\d+(?:[./:-]\d+)*|[A-Z][a-z]{2,})\b/g) ?? [])].slice(0, 8);
  const visibleConversations = conversations.filter((item) => `${item.title} ${item.category ?? ""}`.toLowerCase().includes(query.toLowerCase()));

  if (!isLoaded) return <main className="auth-loading"><span className="brand-mark">m.</span><div className="spinner" /></main>;
  if (!isSignedIn) return <main className="auth-page"><div className="auth-card"><span className="brand-mark">m.</span><div className="eyebrow">A little more present</div><h1>Listen close.<br /><i>Keep what matters.</i></h1><p>Turn the conversations you care about into clear notes, helpful next steps, and context that stays with you.</p><div className="auth-points"><span><AudioLines size={17} />Live transcription</span><span><Sparkles size={17} />Personalized notes</span><span><MessageCircle size={17} />Ask your own context</span></div><SignInButton mode="modal"><button className="btn-primary auth-cta">Get started <ArrowRight size={17} /></button></SignInButton><small>Private by design. You choose when to record.</small></div><div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" /></main>;

  const currentMarkdown = outputs[activeTab] ?? outputs.final ?? selected?.output ?? "";
  const currentTitle = selected?.title || "A fresh page";

  return <main className="app-frame">
    <aside className="sidebar">
      <button className="brand-lockup" onClick={() => { setNav("Home"); setSelected(null); setTranscript(""); setOutputs({}); }}><span className="brand-mark">m.</span><span className="brand-name">manan<span>.ai</span></span><ChevronDown size={14} className="brand-chevron" /></button>
      <button className={`workspace-switch ${nav === "Home" ? "" : ""}`} onClick={() => setShowSettings(true)}><span className="workspace-avatar">M</span><span><b>My workspace</b><small>Personal space</small></span><MoreHorizontal size={17} /></button>
      <div className="side-label">WORKSPACE</div>
      <nav className="main-nav">
        <button className={nav === "Home" ? "active" : ""} onClick={() => setNav("Home")}><Activity size={17} />Home <span className="nav-shortcut">⌘1</span></button>
        <button className={nav === "App context" ? "active" : ""} onClick={() => setNav("App context")}><BookOpen size={17} />App context <span className="nav-count">{conversations.length}</span></button>
        <button className={nav === "Reminders" ? "active" : ""} onClick={() => setNav("Reminders")}><CalendarDays size={17} />Reminders</button>
        <button className={nav === "Chat" ? "active" : ""} onClick={() => { setNav("Chat"); setChatOpen(true); }}><MessageCircle size={17} />Conversation chat</button>
      </nav>
      <div className="side-section-head"><div className="side-label">RECENT</div><button title="Search notes" onClick={() => document.getElementById("search-notes")?.focus()}><Search size={15} /></button></div>
      <div className="recent-search"><Search size={14} /><input id="search-notes" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a conversation" /></div>
      <div className="recent-list">
        {visibleConversations.length ? visibleConversations.slice(0, 8).map((conversation) => <button key={conversation._id} className={`recent-item ${selected?._id === conversation._id ? "selected" : ""}`} onClick={() => openConversation(conversation)}><span className="recent-dot" /><span className="recent-copy"><b>{conversation.title || "Untitled conversation"}</b><small>{conversation.category ?? "Unsorted"} · {timeLabel(conversation.createdAt)}</small></span></button>) : <div className="recent-empty">Your saved conversations<br />will show up here.</div>}
      </div>
      <div className="sidebar-bottom">
        <button className="connect-calendar" onClick={() => window.location.assign("/api/calendar/connect")}><span className="gcal-icon">31</span><span><b>{calendarConnected ? "Calendar connected" : "Connect Calendar"}</b><small>{calendarConnected ? "Reminders go to Google" : "For reminders"}</small></span><ArrowRight size={15} /></button>
        <button className="profile-row"><UserButton appearance={{ elements: { avatarBox: "user-avatar" } }} /><span><b>Your account</b><small>Personal plan</small></span><Settings2 size={16} onClick={() => setShowSettings(true)} /></button>
      </div>
    </aside>

    <section className="main-column">
      <header className="topbar"><div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><b>{nav}</b></div><div className="topbar-right"><span className="privacy-chip"><ShieldCheck size={14} />Private workspace</span><button className="icon-button help-button" title="How Manan works" onClick={() => setShowSettings(true)}><CircleHelp size={17} /></button></div></header>

      {nav === "Home" && <div className="page-content">
        <div className="welcome-line"><div><div className="eyebrow">{new Intl.DateTimeFormat("en-IN", { weekday: "long", month: "long", day: "numeric" }).format(new Date())}</div><h1>{selected ? currentTitle : "Make room to listen."}</h1><p>{selected ? "Your conversation, thoughtfully organized." : "Let the conversation happen. We’ll keep the important parts."}</p></div><button className="quiet-button" onClick={() => setShowSettings(true)}><Settings2 size={16} /> Settings</button></div>

        {!outputs.final && !processing && !selected && <section className="record-card">
          <div className="record-card-head"><div><span className="tiny-label">YOUR LISTENING SPACE</span><h2>What are we listening to?</h2><p>Record a conversation and Manan will turn it into notes that make sense for you.</p></div><div className="record-symbol"><AudioLines size={22} /><span /></div></div>
          <div className="record-consent"><ShieldCheck size={16} /><span><b>A quick reminder:</b> tell everyone they’re being recorded before you begin.</span><span className="consent-caption">Your audio is sent to your connected transcription provider.</span></div>
          {!recording && !connecting ? <button className="record-button" onClick={() => void beginRecording()}><span className="record-button-icon"><Mic size={19} /></span><span><b>Start recording</b><small>Live captions · 250 ms audio chunks</small></span><span className="record-hotkey">SPACE</span></button> : <div className="record-live">
            <div className="live-top"><span className={`live-dot ${reconnecting ? "amber" : ""}`} />{connecting ? "Checking your microphone…" : reconnecting ? "Reconnecting… audio is buffered" : "Listening…"}<span className="record-time">{formatTime(seconds)}</span><button className="stop-button" onClick={() => void stopRecording()} disabled={connecting}><Square size={13} fill="currentColor" /> Stop</button></div>
            <div className="waveform" aria-label="Audio waveform">{waveLevels.map((level, i) => <span key={i} style={{ height: `${4 + level * 38}px`, opacity: 0.36 + level * 0.64 }} />)}</div>
            <div className="live-transcript">{transcript || <span className="transcript-placeholder">Your words will appear here as you speak…</span>}</div>
            {noise && <div className="notice amber-notice"><TriangleAlert size={15} />Too noisy; move closer. Recording continues; unclear words will be marked [inaudible].</div>}
            {reconnecting && <div className="notice amber-notice"><Activity size={15} />Reconnecting… buffered audio will be sent when the connection returns.</div>}
          </div>}
          {error && !processing && <div className="inline-error"><TriangleAlert size={15} />{error}<button onClick={() => setError("")}><X size={14} /></button></div>}
          <div className="record-foot"><span><span className="tiny-green" />English · Hindi · Bengali + code-mixed speech</span><span>Stop any time. Review before processing.</span></div>
        </section>}

        {!outputs.final && !processing && transcript && <section className="review-card">
          <div className="review-head"><div><span className="tiny-label">REVIEW BEFORE PROCESSING</span><h2>Make it yours.</h2><p>Your transcript is editable. Correct a word or choose a different category.</p></div><span className="language-detected"><Waves size={14} />{detectedLanguage}</span></div>
          <textarea className="transcript-edit" value={transcript} onChange={(e) => setTranscript(e.target.value)} aria-label="Editable transcript" />
          {words.some((word) => (word.confidence ?? 1) < 0.6) && <div className="low-confidence"><span>CHECK THESE WORDS</span>{words.filter((word) => (word.confidence ?? 1) < 0.6).map((word, i) => <button key={`${word.text}-${i}`} className="amber-word" onClick={() => correctWord(word.text)}>{word.text} <span>↗</span></button>)}</div>}
          {verified.length > 0 && <div className="verify-list"><span className="verify-label">VERIFY names, dates & numbers</span>{verified.map((item) => <span key={item} className="verify-chip">{item}</span>)}</div>}
          <div className="review-row"><div><div className="tiny-label">CONVERSATION TYPE</div><div className="category-pick-row">{categories.map((category) => <button key={category} onClick={() => setOverrideCategory(category)} className={`category-pick ${categoryInfo[category].color} ${(overrideCategory ?? predictedCategory) === category ? "selected" : ""}`}><span>{categoryInfo[category].icon}</span>{categoryInfo[category].label}</button>)}</div>{classifying && <div className="detecting"><span className="spinner small" /> Finding the right category…</div>}{predictedCategory && !overrideCategory && !classifying && <div className="prediction">Looks like <b>{predictedCategory}</b> ({Math.round((confidence ?? 0) * 100)}%) <button onClick={() => setOverrideCategory(predictedCategory)}>Use this</button></div>}</div><label className="language-select"><span>OUTPUT LANGUAGE</span><select value={language} onChange={(e) => setLanguage(e.target.value)}><option>English</option><option>Hindi</option><option>Bengali</option></select><ChevronDown size={13} /></label></div>
          <div className="review-actions"><button className="text-button" onClick={() => { setTranscript(""); setWords([]); setOverrideCategory(null); setPredictedCategory(null); setError(""); }}>Discard</button><button className="btn-primary" onClick={() => void processTranscript()} disabled={classifying || !transcript.trim()}><Sparkles size={16} />Make my notes <ArrowRight size={15} /></button></div>
          {error && <div className="inline-error"><TriangleAlert size={15} />{error}{error.includes("under 30 words") && <button className="retry-record" onClick={() => { setTranscript(""); setError(""); void beginRecording(); }}>Record again</button>}</div>}
        </section>}

        {processing && <section className="processing-card"><div className="processing-head"><div className="processing-orb"><Sparkles size={22} /></div><div><span className="tiny-label">WORKING THROUGH THE CONVERSATION</span><h2>Keeping the useful parts.</h2><p>Separate agents are writing, researching, and reviewing in parallel.</p></div><span className="progress-count">{progress.filter((p) => p.state !== "running").length} steps</span></div><div className="progress-grid">{progress.map((item, i) => <div className={`progress-item ${item.state === "needs_review" ? "needs-review" : ""}`} key={`${item.node}-${i}`}><span className={`progress-check ${item.state === "redo" ? "retry" : ""}`}>{item.state === "redo" ? <Activity size={13} /> : item.state === "needs_review" ? <TriangleAlert size={13} /> : <Check size={13} />}</span><span>{outputName(item.node)}</span>{item.retry > 0 && <small className="retry-badge">Retry {item.retry}/2</small>}</div>)}</div><div className="processing-note"><span className="spinner small" />This can take a minute while research and review finish.</div>{error && <div className="inline-error"><TriangleAlert size={15} />{error}</div>}</section>}

        {outputs.final && !processing && <section className="results-card">
          <div className="results-heading"><div className="results-category"><CategoryPill category={selected?.category ?? activeCategory ?? undefined} /><span className="result-dot">·</span><span className="result-meta">{new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long" })} <span>·</span> {detectedLanguage}</span></div><div className="results-actions"><button className="icon-button" title="Open conversation chat" onClick={() => { setChatOpen(true); setNav("Chat"); }}><MessageCircle size={16} /></button><button className="icon-button" title="New recording" onClick={() => { setSelected(null); setOutputs({}); setTranscript(""); setProgress([]); }}><Plus size={17} /></button></div></div>
          <div className="result-title-row"><div><h2>{currentTitle}</h2><p>{needsReview ? <span className="review-badge"><TriangleAlert size={13} />Needs review</span> : "Ready when you are."}</p></div><div className="results-actions"><button className="quiet-button" onClick={() => setEditingResult((value) => !value)}><FileText size={14} />{editingResult ? "Close editor" : "Edit transcript"}</button><button className="chat-cta" onClick={() => { setChatOpen(true); setNav("Chat"); }}>Ask about this <MessageCircle size={15} /></button></div></div>
          {editingResult && <div className="rerun-editor"><textarea className="transcript-edit" value={transcript} onChange={(e) => setTranscript(e.target.value)} aria-label="Edit transcript and rerun" /><div className="rerun-actions"><span>Review corrections before the agents run again.</span><button className="btn-primary" onClick={() => void processTranscript()}><Sparkles size={14} />Re-run notes</button></div></div>}
          {reminders.map((reminder, i) => <div className="reminder-chip" key={`${reminder.title}-${i}`}><CalendarDays size={14} /><span>Reminder {reminder.status === "set" ? "set" : "queued"}: {reminder.title}{reminder.dueAt ? ` · ${timeLabel(reminder.dueAt)}` : ""}</span>{reminder.status === "set" && reminder.id && <button onClick={() => void undoReminder(reminder)} title="Undo reminder"><X size={14} /></button>}</div>)}
          <div className="output-tabs">{(tabsByCategory[selected?.category ?? activeCategory ?? "Classroom"] ?? tabsByCategory.Classroom).filter((tab) => Boolean(outputs[tab])).map((tab) => <button key={tab} onClick={() => setActiveTab(tab)} className={activeTab === tab ? "active" : ""}>{names[tab] ?? "Overview"}</button>)}<button className="transcript-tab" onClick={() => setActiveTab("transcript")}>Transcript</button></div>
          {activeTab === "transcript" ? <div className="markdown-body transcript-result">{transcript || selected?.transcript}</div> : <Markdown text={currentMarkdown} />}
          <div className="result-footer"><span><ShieldCheck size={14} />Based on your conversation and linked sources</span><button className="text-button" onClick={() => setChatOpen(!chatOpen)}>Ask a follow-up <ArrowRight size={14} /></button></div>
        </section>}

        {!selected && !transcript && !processing && conversations.length > 0 && <section className="continue-card"><div className="continue-head"><div><span className="tiny-label">PICK UP WHERE YOU LEFT OFF</span><h2>Your recent conversations</h2></div><button className="text-button" onClick={() => setNav("App context")}>See all <ArrowRight size={14} /></button></div><div className="continue-grid">{conversations.slice(0, 3).map((conversation) => <button key={conversation._id} className="continue-item" onClick={() => openConversation(conversation)}><span className={`continue-icon ${categoryInfo[conversation.category ?? "Classroom"].color}`}>{categoryInfo[conversation.category ?? "Classroom"].icon}</span><span className="continue-copy"><b>{conversation.title}</b><small><CategoryPill category={conversation.category} />{timeLabel(conversation.createdAt)}</small></span><ArrowRight size={15} /></button>)}</div></section>}

        {!selected && !transcript && !processing && <div className="category-guide"><div className="category-guide-head"><div><span className="tiny-label">MADE FOR YOUR REAL LIFE</span><h2>Every conversation, a little clearer.</h2></div><span className="guide-aside">Your words, thoughtfully carried forward.</span></div><div className="category-grid">{categories.map((category) => <div key={category} className="category-card"><span className={`guide-icon ${categoryInfo[category].color}`}>{categoryInfo[category].icon}</span><div><h3>{categoryInfo[category].label}</h3><p>{categoryInfo[category].desc}</p></div><ArrowDown size={14} /></div>)}</div></div>}
      </div>}

      {nav === "App context" && <div className="page-content"><div className="welcome-line"><div><div className="eyebrow">A library that learns with you</div><h1>App context</h1><p>Your finished notes are kept here, ready for the next question.</p></div><span className="context-count"><BookOpen size={16} />{conversations.length} {conversations.length === 1 ? "note" : "notes"}</span></div><div className="context-list">{conversations.length ? conversations.map((conversation) => <button key={conversation._id} className="context-item" onClick={() => openConversation(conversation)}><span className={`context-icon ${categoryInfo[conversation.category ?? "Classroom"].color}`}>{categoryInfo[conversation.category ?? "Classroom"].icon}</span><span className="context-copy"><b>{conversation.title}</b><small><CategoryPill category={conversation.category} />{timeLabel(conversation.createdAt)}</small><p>{conversation.output?.slice(0, 160).replaceAll("#", "") ?? "Your conversation is being prepared."}</p></span><ArrowRight size={16} /></button>) : <EmptyState icon={<BookOpen />} title="Your context starts here" text="Finished notes from your conversations will be saved here automatically." />}</div></div>}

      {nav === "Reminders" && <div className="page-content"><div className="welcome-line"><div><div className="eyebrow">Dates worth remembering</div><h1>Reminders</h1><p>Explicit deadlines from your conversations, in one place.</p></div><button className="quiet-button" onClick={() => window.location.assign("/api/calendar/connect")}><CalendarDays size={16} />{calendarConnected ? "Calendar connected" : "Connect Calendar"}</button></div><div className="reminder-list">{conversations.flatMap((conversation) => (conversation.reminders ?? []).map((reminder) => ({ ...reminder, conversationTitle: conversation.title }))).filter((reminder) => reminder.status !== "cancelled").map((reminder) => <div key={reminder._id} className="reminder-row"><span className="reminder-date"><CalendarDays size={16} /></span><span><b>{reminder.title}</b><small>{reminder.conversationTitle} · {reminder.dueAt ? new Date(reminder.dueAt).toLocaleString() : "Date not specified"}</small></span><span className={`reminder-status ${reminder.status}`}>{reminder.status === "set" ? "In Calendar" : "Queued"}</span></div>)}{conversations.every((conversation) => !conversation.reminders?.length) && <EmptyState icon={<CalendarDays />} title="No reminders yet" text="Manan will pick up explicit deadlines and appointment dates as it makes your notes." />}</div></div>}

      {nav === "Chat" && <div className="page-content chat-page"><div className="welcome-line"><div><div className="eyebrow">Ask your own context</div><h1>A conversation that remembers.</h1><p>Choose a note on the left, then ask a question about what was said.</p></div></div>{selected ? <ChatPanel conversation={selected} messages={chatMessages} input={chatInput} setInput={setChatInput} loading={chatLoading} onSubmit={askChat} /> : <EmptyState icon={<MessageCircle />} title="Choose a conversation first" text="Open any conversation from Recent to ask a follow-up grounded in its saved context." />}</div>}

      <footer className="main-footer"><span>Manan AI <span>·</span> Your words stay yours.</span><span><span className="tiny-green" />{integrations?.llm ? "All systems ready" : "Connect an LLM to begin"}</span></footer>
    </section>

    {chatOpen && nav !== "Chat" && <aside className="chat-drawer"><div className="drawer-head"><div><span className="tiny-label">YOUR CONVERSATION</span><h3>Ask Manan</h3></div><button className="icon-button" onClick={() => setChatOpen(false)}><X size={16} /></button></div>{selected ? <ChatPanel conversation={selected} messages={chatMessages} input={chatInput} setInput={setChatInput} loading={chatLoading} onSubmit={askChat} compact /> : <EmptyState icon={<MessageCircle />} title="Open a note to chat" text="Choose one of your saved conversations first." />}</aside>}
    {showSettings && <div className="modal-backdrop" onClick={() => setShowSettings(false)}><div className="settings-modal" onClick={(event) => event.stopPropagation()}><div className="drawer-head"><div><span className="tiny-label">YOUR WORKSPACE</span><h3>Connections & privacy</h3></div><button className="icon-button" onClick={() => setShowSettings(false)}><X size={16} /></button></div><p className="settings-intro">Manan uses your connected services to process your recordings and save your notes. Add their credentials in your environment to enable each one.</p><div className="integration-list">{Object.entries(integrations ?? {}).map(([key, connected]) => <div key={key} className="integration-row"><span className={`integration-icon ${connected ? "on" : ""}`}>{connected ? <Check size={15} /> : <X size={14} />}</span><span><b>{key === "llm" ? "Language model" : key === "langcache" ? "Redis LangCache" : key === "redis" ? "Redis Agent Memory" : key === "mongodb" ? "MongoDB" : key === "wispr" ? "Wispr transcription" : key === "tavily" ? "Tavily web research" : "Google Calendar"}</b><small>{connected ? "Connected and ready" : "Add credentials to .env.local"}</small></span><span className={`connection-state ${connected ? "on" : ""}`}>{connected ? "Ready" : "Not connected"}</span></div>)}</div><div className="settings-note"><ShieldCheck size={16} />Audio is streamed to the transcription service. Finished Markdown is stored in MongoDB and Redis LangCache. Redis Agent Memory stores your chat session.</div></div></div>}
  </main>;
}

function EmptyState({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) { return <div className="empty-state"><span className="empty-icon">{icon}</span><h2>{title}</h2><p>{text}</p></div>; }
function Markdown({ text }: { text: string }) {
  if (!text) return <div className="markdown-body"><p>Notes are being saved…</p></div>;
  return <div className="markdown-body">{text.split("\n").map((line, i) => {
    const clean = line.trim(); if (!clean) return <div key={i} className="md-space" />;
    if (clean.startsWith("### ")) return <h3 key={i}>{clean.slice(4)}</h3>;
    if (clean.startsWith("## ")) return <h2 key={i}>{clean.slice(3)}</h2>;
    if (clean.startsWith("# ")) return <h2 key={i}>{clean.slice(2)}</h2>;
    if (/^[-*] /.test(clean)) return <div className="md-bullet" key={i}><span />{inline(clean.slice(2))}</div>;
    if (/^\d+\. /.test(clean)) return <div className="md-bullet" key={i}><span className="number-dot">{clean.match(/^\d+/)?.[0]}</span>{inline(clean.replace(/^\d+\. /, ""))}</div>;
    if (clean.startsWith(">")) return <blockquote key={i}>{inline(clean.slice(1).trim())}</blockquote>;
    return <p key={i}>{inline(clean)}</p>;
  })}</div>;
}
function inline(text: string) { return text.split(/(\*\*.*?\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)]+\))/g).map((part, i) => { if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>; if (part.startsWith("`") && part.endsWith("`")) return <code key={i}>{part.slice(1, -1)}</code>; const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/); if (link) return <a key={i} href={link[2]} target="_blank" rel="noreferrer">{link[1]}</a>; return part; }); }
function ChatPanel({ conversation, messages, input, setInput, loading, onSubmit, compact = false }: { conversation: Conversation; messages: ChatMessage[]; input: string; setInput: (value: string) => void; loading: boolean; onSubmit: (event: React.FormEvent) => void; compact?: boolean }) {
  return <div className={`chat-panel ${compact ? "compact" : ""}`}>
    <div className="chat-context"><span className="context-pulse" /><span>Using context from <b>{conversation.title}</b></span><CategoryPill category={conversation.category} /></div>
    <div className="chat-messages">
      {messages.length === 0 && <div className="chat-welcome"><span className="chat-sparkle"><Sparkles size={18} /></span><h3>What would you like to remember?</h3><p>Ask about decisions, a medicine’s timing, a concept from class, or what to do next.</p><div className="suggested-questions">{["What are the main takeaways?", "What should I follow up on?"].map((suggestion) => <button key={suggestion} onClick={() => setInput(suggestion)}>{suggestion}<ArrowRight size={13} /></button>)}</div></div>}
      {messages.map((message, index) => <div key={index} className={`chat-message ${message.role}`}><span className="chat-avatar">{message.role === "user" ? "Y" : "m."}</span><div><span className="chat-sender">{message.role === "user" ? "You" : "Manan"}</span><p>{message.content}</p>{message.role === "assistant" && message.citations?.length ? <div className="chat-citations">{message.citations.map((source, i) => <span key={`${source.conversationId}-${i}`}><BookOpen size={11} />Source {i + 1} · {source.category ?? "App context"}</span>)}</div> : null}</div></div>)}
      {loading && <div className="chat-thinking"><span className="spinner small" />Looking through your notes…</div>}
    </div>
    <form className="chat-composer" onSubmit={onSubmit}><textarea value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask a question about this conversation…" rows={2} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} /><div className="composer-bottom"><span><Command size={12} /> Enter to ask · Shift + Enter for a new line</span><button type="submit" disabled={loading || !input.trim()} aria-label="Send message"><Send size={15} /></button></div></form>
  </div>;
}
