"use client";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
export function OfflineBanner() {
  const health = useQuery({ queryKey: ["health"], queryFn: async () => { const response = await fetch("/api/health", { cache: "no-store" }); if (!response.ok) throw new Error("offline"); return z.object({ status: z.string() }).parse(await response.json()); }, refetchInterval: 30_000, retry: 0 });
  if ((typeof navigator !== "undefined" && !navigator.onLine) || health.isError) return <div role="status" className="border-b bg-amber-50 px-4 py-2 text-center text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">You’re offline. We’ll reconnect when your connection returns.</div>;
  return null;
}
