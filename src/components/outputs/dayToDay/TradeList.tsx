"use client";
import { useState } from "react";
import { Clipboard } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@src/components/ui/button";
import { Card,CardContent } from "@src/components/ui/card";
import { Checkbox } from "@src/components/ui/checkbox";
import { useLists } from "@src/hooks/useLists";
import { useToggleListItem } from "@src/hooks/useToggleChecklistItem";
import { selectListProgress } from "@src/lib/checklistCache";
import type { LiveListItem } from "@src/types/checklists";

function TradeItem({item}:{item:LiveListItem}){
  const mutation=useToggleListItem(item.id);
  return <li className={`flex min-h-11 items-center gap-3 px-2 ${mutation.isPending?"opacity-70":""}`}>
    <label className="flex min-h-11 flex-1 items-center gap-3"><Checkbox checked={item.checked} aria-checked={item.checked} aria-label={item.text} onChange={(event)=>mutation.mutate(event.currentTarget.checked)}/><span className={item.checked?"text-sm text-muted-foreground line-through":"text-sm"}>{item.text}{item.quantity!==undefined&&<span className="ml-2 text-xs text-muted-foreground">{item.quantity}</span>}</span></label>
  </li>;
}
export function TradeList({conversationId,outputId}:{conversationId:string;outputId:string}){
  const query=useLists(conversationId),[copying,setCopying]=useState(false),list=query.data?.find((entry)=>entry.outputId===outputId);
  if(query.isPending)return <Card><CardContent className="p-5"><div className="h-40 animate-pulse rounded bg-muted"/></CardContent></Card>;
  if(query.isError)return <Card><CardContent className="p-5"><p role="alert" className="text-sm text-destructive">Couldn’t load the live buying and selling list.</p></CardContent></Card>;
  if(!list)return <Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">No buying or selling items were identified.</p></CardContent></Card>;
  const progress=selectListProgress(list.items);
  const copy=async()=>{setCopying(true);try{const text=list.items.map((item)=>`- [${item.checked?"x":" "}] ${item.text}${item.quantity!==undefined?` (${item.quantity})`:""}`).join("\n");await navigator.clipboard.writeText(text);toast.success("List copied");}catch{toast.error("Couldn’t copy this list.");}finally{setCopying(false);}};
  return <Card><CardContent className="p-5"><div className="mb-3 flex items-start justify-between gap-2"><div><h2 className="font-semibold">Buy and sell list</h2><p className="mt-1 text-xs text-muted-foreground">{progress.checkedCount} of {progress.total} checked</p></div><Button size="sm" variant="outline" onClick={()=>void copy()} disabled={copying}><Clipboard className="size-4"/>Copy list</Button></div>
    {(["buy","sell"] as const).map((type)=>{const group=list.items.filter((item)=>item.type===type),groupProgress=selectListProgress(group);return <section key={type} className="mt-4"><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{type==="buy"?"Buy":"Sell"} · {groupProgress.checkedCount} of {groupProgress.total}</h3>{group.length?<ul className="mt-1 space-y-1">{group.map((item)=><TradeItem key={item.id} item={item}/>)}</ul>:<p className="mt-1 text-sm text-muted-foreground">No {type} items.</p>}</section>;})}
    {progress.openCount===0&&<p className="mt-4 text-sm text-muted-foreground">All done</p>}
  </CardContent></Card>;
}
