"use client";

import { useEffect, useState } from "react";
import { featureEnvVars, type Feature } from "@/app/config/features.config";

const labels: Record<Feature, { title: string; effect: string }> = {
  gemini: { title: "Google API key", effect: "AI processing is disabled." },
  clerk: { title: "Authentication key", effect: "Sign-in and protected data are disabled." },
  mongodb: { title: "MongoDB URI", effect: "Saving and loading data are disabled." },
  redisIrisMemory: { title: "Redis Iris key", effect: "App context was skipped; completed data still saves to MongoDB." },
  redisIrisLangCache: { title: "Redis Iris key", effect: "App context cache was skipped; completed data still saves to MongoDB." },
  assemblyai: { title: "AssemblyAI key", effect: "Transcription is disabled." },
  tavily: { title: "Tavily key", effect: "Research is disabled." },
  googleCalendar: { title: "Google Calendar credentials", effect: "Calendar connect is disabled." },
};

type FeatureStatus = { configured: boolean; envVars: readonly string[] };

export function SetupBanner({ features }: { features: Record<Feature, FeatureStatus> }) {
  const [dismissed, setDismissed] = useState(false);
  const [notice, setNotice] = useState<string>();
  useEffect(() => { try { setDismissed(window.localStorage.getItem("manan-setup-dismissed") === "1"); } catch { setDismissed(false); } }, []);
  useEffect(() => {
    const onMissingKey = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      setNotice(detail?.message || "A feature key is not set.");
      setDismissed(false);
    };
    window.addEventListener("manan:key-not-set", onMissingKey);
    return () => window.removeEventListener("manan:key-not-set", onMissingKey);
  }, []);
  const missing = (Object.keys(featureEnvVars) as Feature[]).filter((feature) => !features[feature]?.configured);
  if ((dismissed || missing.length === 0) && !notice) return null;
  return <aside role="status" aria-label="Setup status" className="rounded-xl border border-amber-300/50 bg-amber-50/80 p-4 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100" data-testid="setup-banner">
    <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">Setup status</h2>{notice && <p className="mt-2">{notice}</p>}<ul className="mt-2 space-y-1">{missing.map((feature) => <li key={feature}>{labels[feature].title} not set. {labels[feature].effect}</li>)}</ul></div><button type="button" aria-label="Dismiss setup status" className="rounded px-2 py-1 text-xs underline" onClick={() => { try { window.localStorage.setItem("manan-setup-dismissed", "1"); } catch { /* Dismiss for this view even if storage is unavailable. */ } setDismissed(true); setNotice(undefined); }}>Dismiss</button></div>
  </aside>;
}
