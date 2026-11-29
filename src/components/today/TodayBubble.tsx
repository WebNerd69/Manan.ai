"use client";
import dynamic from "next/dynamic";
import { Layers } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { digestQueryKey, fetchTodayDigest, useTodayDigest } from "@src/hooks/useTodayDigest";

const TodayOverlay = dynamic(() => import("./TodayOverlay").then((module) => module.TodayOverlay), { ssr: false });
export function TodayBubble() {
  const [open, setOpen] = useState(false), queryClient = useQueryClient();
  const digest = useTodayDigest("today");
  const previousCount = useRef<number | undefined>(undefined), [pulse, setPulse] = useState(false);
  const warm = () => { const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; void queryClient.prefetchQuery({ queryKey: digestQueryKey("today", timezone), queryFn: () => fetchTodayDigest("today", timezone), staleTime: 60_000 }); };
  useEffect(() => {
    const sync = () => setOpen(new URLSearchParams(window.location.search).get("today") === "1");
    sync(); window.addEventListener("popstate", sync); return () => window.removeEventListener("popstate", sync);
  }, []);
  useEffect(() => {
    const next = digest.data?.counts.total;
    if (next === undefined) return;
    if (previousCount.current !== undefined && next > previousCount.current) { setPulse(true); const timer = setTimeout(() => setPulse(false), 550); previousCount.current = next; return () => clearTimeout(timer); }
    previousCount.current = next;
  }, [digest.data?.counts.total]);
  const setUrlOpen = (next: boolean) => {
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("today", "1"); else url.searchParams.delete("today");
    if (next) window.history.pushState({}, "", `${url.pathname}${url.search}${url.hash}`);
    else window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    setOpen(next);
  };
  const count = digest.data?.counts.total ?? 0;
  return <>
    <button type="button" aria-label={`Open today's cards (${count})`} onMouseEnter={warm} onFocus={warm} onTouchStart={warm} onClick={() => setUrlOpen(true)} className={`today-bubble fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.75rem)] right-4 z-40 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:bottom-6 md:right-6 ${pulse ? "today-bubble-pulse" : ""}`}>
      <Layers className="size-5" aria-hidden="true" />
      {count > 0 && <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 flex size-5 items-center justify-center rounded-full border-2 border-background bg-foreground text-[10px] font-semibold text-background">{count > 99 ? "99+" : count}</span>}
    </button>
    {open && <TodayOverlay open={open} onOpenChange={setUrlOpen} />}
  </>;
}
