"use client";
import { AlertTriangle, BadgeCheck, SearchX } from "lucide-react";
import type { ThingsToRemember } from "@src/types/dayToDay";

type Flag = ThingsToRemember["flags"][number];
const labels: Record<Flag["type"], string> = { verify: "Verify", research_unavailable: "Research unavailable", low_confidence: "Low confidence", not_mentioned: "Not mentioned", needs_review: "Needs review" };
export function FlagChip({ flag }: { flag: Flag }) {
  const Icon = flag.type === "verify" || flag.type === "low_confidence" || flag.type === "needs_review" ? AlertTriangle : flag.type === "research_unavailable" ? SearchX : BadgeCheck;
  return <span title={flag.reason} className="inline-flex items-center gap-1 rounded-full border border-amber-700/30 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-950 dark:border-amber-300/30 dark:bg-amber-950 dark:text-amber-100"><Icon className="size-3.5" aria-hidden="true"/>{labels[flag.type]}: {flag.text}</span>;
}
