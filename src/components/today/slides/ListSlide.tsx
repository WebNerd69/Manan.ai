"use client";
import Link from "next/link";
import { Clipboard,ShoppingBasket } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@src/components/ui/button";
import { Checkbox } from "@src/components/ui/checkbox";
import { useToggleListItem } from "@src/hooks/useToggleChecklistItem";
import { selectListProgress } from "@src/lib/checklistCache";
import { categoryDotClass } from "@src/lib/digest";
import type { TodaySlide } from "@src/lib/digest";

type ListItem=Extract<TodaySlide,{kind:"list"}>["items"][number];
function ListItemRow({item}:{item:ListItem}){
  const mutation=useToggleListItem(item.id);
 return <label className={`flex min-h-10 items-center gap-3 px-2 ${mutation.isPending?"opacity-70":""}`}><Checkbox checked={item.checked} aria-checked={item.checked} aria-label={item.text} onChange={(event)=>mutation.mutate(event.currentTarget.checked)}/><span className={`text-sm ${item.checked?"text-muted-foreground line-through":""}`}>{item.text}{item.quantity!==undefined&&<span className="ml-2 text-xs text-muted-foreground">{item.quantity}</span>}</span></label>;
}
export function ListSlide({slide}:{slide:Extract<TodaySlide,{kind:"list"}>}){
 const progress=selectListProgress(slide.items);
 const copy=async()=>{try{await navigator.clipboard.writeText(slide.items.map((item)=>`- [${item.checked?"x":" "}] ${item.text}${item.quantity!==undefined?` (${item.quantity})`:""}`).join("\n"));toast.success("List copied");}catch{toast.error("Couldn’t copy this list.");}};
 return <><div className="flex items-center gap-2 text-xs text-muted-foreground"><ShoppingBasket className="size-4"/>List<span className="ml-auto">{progress.checkedCount} of {progress.total} checked</span></div><div className="flex items-start justify-between gap-2"><div><h2 className="mt-4 text-lg font-semibold">{slide.title}</h2><Link className="mt-1 inline-flex min-h-8 items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline" href={`/conversations/${encodeURIComponent(slide.conversationId)}`}><span aria-hidden="true" className={`size-2 rounded-full ${categoryDotClass(slide.category)}`}/>Open conversation</Link></div><Button size="sm" variant="outline" onClick={()=>void copy()} className="mt-3"><Clipboard className="size-3.5"/>Copy list</Button></div>{(["buy","sell"] as const).map((type)=>{const items=slide.items.filter((item)=>item.type===type),groupProgress=selectListProgress(items);return <section key={type} className="mt-4"><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{type==="buy"?"Buy":"Sell"} · {groupProgress.checkedCount} of {groupProgress.total}</h3><div className="mt-1">{items.map((item)=><ListItemRow key={item.id} item={item}/>)}</div></section>;})}{progress.total>0&&progress.openCount===0&&<p className="mt-3 text-sm text-muted-foreground">All done</p>}</>;
}