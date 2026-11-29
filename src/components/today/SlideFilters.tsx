"use client";
import { ToggleGroup, ToggleGroupItem } from "@src/components/ui/toggle-group";
import type { SlideFilter } from "@src/lib/digest";

export function SlideFilters({ value, onChange, counts }: { value: SlideFilter; onChange: (value: SlideFilter) => void; counts: Record<SlideFilter, number> }) {
  const labels: { id: SlideFilter; label: string }[] = [{ id: "all", label: "All" }, { id: "todos", label: "To-dos" }, { id: "lists", label: "Lists" }, { id: "flashcards", label: "Flashcards" }];
  return <ToggleGroup type="single" value={value} onValueChange={(next) => { if (next) onChange(next as SlideFilter); }} aria-label="Filter today's slides" className="flex flex-wrap gap-1">
    {labels.map((item) => <ToggleGroupItem key={item.id} value={item.id} className="min-h-9 gap-1.5 rounded-full border px-3 text-xs data-[state=on]:border-foreground">{item.label}<span className="text-muted-foreground">{counts[item.id]}</span></ToggleGroupItem>)}
  </ToggleGroup>;
}
