"use client";
import { useMutation,useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { apiRequest } from "@src/lib/apiClient";
import { LiveListItemSchema,LiveTaskSchema } from "@src/types/checklists";
import { applyChecklistPatch,checklistQueryPredicate,snapshotChecklistCaches,restoreChecklistCaches,type ChecklistKind } from "@src/lib/checklistCache";
import { broadcastChecklistUpdate } from "@src/lib/checklistSync";

const TaskResponseSchema=z.object({task:LiveTaskSchema,aggregate:z.object({conversationId:z.string(),doneCount:z.number(),openCount:z.number()})});
const ListResponseSchema=z.object({item:LiveListItemSchema,aggregate:z.object({outputId:z.string(),checkedCount:z.number(),openCount:z.number(),buy:z.object({checkedCount:z.number(),openCount:z.number()}),sell:z.object({checkedCount:z.number(),openCount:z.number()})})});
const MutationResponseSchema=z.union([TaskResponseSchema,ListResponseSchema]);
export function useToggleChecklistItem(kind:ChecklistKind,id:string){
  const client=useQueryClient();
  let retryDesired:boolean|undefined;
  const mutation=useMutation({
    scope:{id:`${kind}:${id}`},networkMode:"online",
    mutationFn:async(desired:boolean)=>{
      const endpoint=kind==="task"?`/api/tasks/${encodeURIComponent(id)}`:`/api/list-items/${encodeURIComponent(id)}`;
      const body=kind==="task"?{done:desired}:{checked:desired};
      return apiRequest(endpoint,MutationResponseSchema,{method:"PATCH",body:JSON.stringify(body)});
    },
    onMutate:async(desired)=>{
      retryDesired=desired;
      await client.cancelQueries({predicate:(query)=>checklistQueryPredicate(query.queryKey)});
      const snapshots=snapshotChecklistCaches(client),field=kind==="task"?"done":"checked";
      applyChecklistPatch(client,kind,id,{id,[field]:desired,updatedAt:new Date().toISOString()});
      if(typeof navigator!=="undefined"&&!navigator.onLine)toast.info("Will sync when you're back online");
      return{snapshots,desired};
    },
    onSuccess:(response)=>{
      const item="task"in response?response.task:response.item;
      const itemId=String(item.id??("taskId"in item?item.taskId:undefined)??id);
      applyChecklistPatch(client,kind,itemId,item,{server:true});
      broadcastChecklistUpdate(kind,item);
      const desired=kind==="task"?item.done:item.checked;
      if(kind==="task")toast.success(desired?"Task completed":"Reopened");
      else toast.success(desired?(item.type==="buy"?"Marked as bought":"Marked as sold"):"Reopened");
    },
    onError:(_error,_desired,context)=>{
      if(context)restoreChecklistCaches(client,context.snapshots);
      toast.error("Couldn't update the item. Reverted.",{action:{label:"Retry",onClick:()=>{if(retryDesired!==undefined)mutation.mutate(retryDesired);}}});
    },
    onSettled:()=>{void client.invalidateQueries({predicate:(query)=>checklistQueryPredicate(query.queryKey)});},
  });
  return mutation;
}
export function useToggleTask(id:string){return useToggleChecklistItem("task",id);}
export function useToggleListItem(id:string){return useToggleChecklistItem("listItem",id);}
