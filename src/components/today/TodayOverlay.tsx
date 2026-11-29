"use client";
import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@src/components/ui/dialog";
import { Button } from "@src/components/ui/button";
import { Skeleton } from "@src/components/ui/skeleton";
import { useTodayDigest } from "@src/hooks/useTodayDigest";
import { buildTodaySlides, type SlideFilter } from "@src/lib/digest";
import { SlideFilters } from "./SlideFilters";
import { SlideCarousel } from "./SlideCarousel";
import { TodayEmpty } from "./slides/TodayEmpty";

export function TodayOverlay({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [range, setRange] = useState<"today"|"week">("today"), [filter, setFilter] = useState<SlideFilter>("all");
  const query = useTodayDigest(range);
  const slides = useMemo(() => query.data ? buildTodaySlides(query.data,filter) : [], [query.data,filter]);
  const counts = query.data ? { all: query.data.counts.total, todos:query.data.counts.todoLists,lists:query.data.counts.lists,flashcards:query.data.counts.cards } : { all:0,todos:0,lists:0,flashcards:0 };
  const allItemIds = useMemo(() => query.data?.lists.flatMap((list) => list.items.map((item) => item.id)) ?? [], [query.data?.lists]);
  const close = (value: boolean) => { onOpenChange(value); if (!value) document.querySelector<HTMLButtonElement>("[aria-label^=\"Open today's cards\"]")?.focus(); };
  const dateLabel = query.data ? new Intl.DateTimeFormat(undefined,{weekday:"long",month:"long",day:"numeric",timeZone:query.data.timezone}).format(new Date()) : new Intl.DateTimeFormat(undefined,{month:"long",day:"numeric"}).format(new Date());
  return <Dialog open={open} onOpenChange={close}>
    <DialogContent className="today-dialog flex h-[100dvh] w-full max-w-none flex-col gap-0 overflow-hidden rounded-none p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-[calc(env(safe-area-inset-top)+1rem)] sm:h-[80dvh] sm:max-w-4xl sm:rounded-2xl sm:p-6">
      <DialogHeader className="pr-10 text-left"><div className="flex flex-wrap items-start justify-between gap-3"><div><DialogTitle className="text-2xl">Today</DialogTitle><DialogDescription>{dateLabel}</DialogDescription></div><div className="mr-8 flex rounded-full border p-1"><button aria-pressed={range==="today"} className={`min-h-8 rounded-full px-3 text-xs ${range==="today"?"bg-accent":"text-muted-foreground"}`} onClick={()=>setRange("today")}>Today</button><button aria-pressed={range==="week"} className={`min-h-8 rounded-full px-3 text-xs ${range==="week"?"bg-accent":"text-muted-foreground"}`} onClick={()=>setRange("week")}>Last 7 days</button></div></div></DialogHeader>
      <div className="mt-4"><SlideFilters value={filter} onChange={setFilter} counts={counts}/></div>
      <div className="flex min-h-0 flex-1 flex-col pt-3">
        {query.isPending ? <div className="flex flex-1 items-center justify-center"><div className="w-[min(86vw,22rem)] space-y-4 rounded-xl border p-5"><Skeleton className="h-4 w-24"/><Skeleton className="h-6 w-3/4"/><Skeleton className="h-56 w-full"/></div></div> : query.isError ? <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center"><p className="text-sm text-muted-foreground">Couldn’t load today’s cards.</p><Button variant="outline" onClick={()=>void query.refetch()}>Retry</Button></div> : slides.length ? <SlideCarousel key={`${range}:${filter}`} slides={slides} allItemIds={allItemIds}/> : query.data?.counts.total === 0 && range === "today" && filter === "all" ? <TodayEmpty onWeek={()=>setRange("week")}/> : <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">No items in this filter.</div>}
      </div>
    </DialogContent>
  </Dialog>;
}
