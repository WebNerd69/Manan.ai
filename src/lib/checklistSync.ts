"use client";
import { useEffect } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { applyChecklistPatch, checklistQueryPredicate, type ChecklistKind } from "@src/lib/checklistCache";

export type ChecklistBroadcast={type:"checklist-item-updated";kind:ChecklistKind;item:Record<string,unknown>;senderId:string};
const CHECKLIST_SENDER_ID=typeof crypto!=="undefined"&&"randomUUID"in crypto?crypto.randomUUID():`${Date.now()}-${Math.random()}`;
export function broadcastChecklistUpdate(kind:ChecklistKind,item:Record<string,unknown>){
  if(typeof BroadcastChannel==="undefined")return;
  try{const channel=new BroadcastChannel("manan-checklists");channel.postMessage({type:"checklist-item-updated",kind,item,senderId:CHECKLIST_SENDER_ID} satisfies ChecklistBroadcast);channel.close();}catch{/* BroadcastChannel is optional in embedded/private contexts. */}
}
export function useChecklistSync(queryClient:QueryClient){
  useEffect(()=>{
    if(typeof BroadcastChannel==="undefined")return;
    const channel=new BroadcastChannel("manan-checklists");
    channel.onmessage=(event:MessageEvent<ChecklistBroadcast>)=>{
      const message=event.data;
      if(!message||message.type!=="checklist-item-updated"||message.senderId===CHECKLIST_SENDER_ID||!message.item)return;
      const id=String(message.item.id??message.item.taskId??"");if(!id)return;
      applyChecklistPatch(queryClient,message.kind,id,message.item,{server:true});
      void queryClient.invalidateQueries({predicate:(query)=>checklistQueryPredicate(query.queryKey)});
    };
    return()=>{channel.onmessage=null;channel.close();};
  },[queryClient]);
}
