"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Clipboard, ShoppingBasket } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@src/components/ui/button";
import { Checkbox } from "@src/components/ui/checkbox";
import type { TodaySlide } from "@src/lib/digest";
import { categoryDotClass } from "@src/lib/digest";

export function ListSlide({ slide, allItemIds }: { slide: Extract<TodaySlide, { kind: "list" }>; allItemIds: string[] }) {
  const [checked, setChecked] = useState<string[]>([]), key = "manan-today-checked";
  useEffect(() => { try { const saved = JSON.parse(localStorage.getItem(key) ?? "[]") as string[]; const live = new Set(allItemIds); const next = saved.filter((item) => live.has(item)); setChecked(next); localStorage.setItem(key, JSON.stringify(next)); } catch { setChecked([]); } }, [allItemIds]);
  const toggle = (itemId: string) => { const next = checked.includes(itemId) ? checked.filter((id) => id !== itemId) : [...checked, itemId]; setChecked(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage is an optional convenience */ } };
  const copyList = async () => { try { await navigator.clipboard.writeText(slide.items.map((item) => `${item.type === "buy" ? "Buy" : "Sell"}: ${item.text}${item.quantity ? ` (${item.quantity})` : ""}`).join("\n")); toast.success("List copied"); } catch { toast.error("Couldn’t copy this list."); } };
  return <><div className="flex items-center gap-2 text-xs text-muted-foreground"><ShoppingBasket className="size-4" />List</div><div className="flex items-start justify-between gap-2"><div><h2 className="mt-4 text-lg font-semibold">{slide.title}</h2><Link className="mt-1 inline-flex min-h-8 items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline" href={`/conversations/${encodeURIComponent(slide.conversationId)}`}><span aria-hidden="true" className={`size-2 rounded-full ${categoryDotClass(slide.category)}`} />Open conversation</Link></div><Button size="sm" variant="outline" onClick={copyList} className="mt-3"><Clipboard className="size-3.5" />Copy list</Button></div>{(["buy", "sell"] as const).map((type) => <section key={type} className="mt-4"><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{type === "buy" ? "Buy" : "Sell"}</h3><div className="mt-1">{slide.items.filter((item) => item.type === type).map((item) => <label key={item.id} className="flex min-h-10 items-center gap-3 px-2"><Checkbox checked={checked.includes(item.id)} onChange={() => toggle(item.id)} /><span className={`text-sm ${checked.includes(item.id) ? "text-muted-foreground line-through" : ""}`}>{item.text}{item.quantity && <span className="ml-2 text-xs text-muted-foreground">{item.quantity}</span>}</span></label>)}</div></section>)}</>;
}
