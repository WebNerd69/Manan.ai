import type { QueryClient, QueryKey } from "@tanstack/react-query";

export type ChecklistKind="task"|"listItem";
export type ChecklistPatch=Record<string,unknown>;
export type ChecklistSnapshot={queryKey:QueryKey;data:unknown};
export const checklistKeys={
  tasks:()=>["tasks"] as const,
  taskConversation:(conversationId:string)=>["tasks",conversationId] as const,
  lists:()=>["lists"] as const,
  listConversation:(conversationId:string)=>["lists",conversationId] as const,
  outputs:()=>["outputs"] as const,
  outputConversation:(conversationId:string)=>["outputs",conversationId] as const,
  digest:()=>["today-digest"] as const,
};
export const checklistQueryPredicate=(queryKey:QueryKey)=>["tasks","lists","outputs","today-digest"].includes(String(queryKey[0]));

export function selectTodoProgress(tasks:readonly {done:boolean}[]){const doneCount=tasks.filter((task)=>task.done).length;return{doneCount,openCount:tasks.length-doneCount,total:tasks.length};}
export function selectListProgress(items:readonly {checked:boolean;type:"buy"|"sell"}[]){const group=(type:"buy"|"sell")=>{const typed=items.filter((item)=>item.type===type),checkedCount=typed.filter((item)=>item.checked).length;return{checkedCount,openCount:typed.length-checkedCount,total:typed.length};};const buy=group("buy"),sell=group("sell"),checkedCount=buy.checkedCount+sell.checkedCount;return{checkedCount,openCount:items.length-checkedCount,total:items.length,buy,sell};}

function newer(current:Record<string,unknown>,patch:ChecklistPatch){
  if(typeof patch.version==="number"&&typeof current.version==="number"&&patch.version!==current.version)return patch.version>current.version;
  if(typeof patch.updatedAt==="string"&&typeof current.updatedAt==="string")return Date.parse(patch.updatedAt)>Date.parse(current.updatedAt);
  return true;
}
function isTarget(value:Record<string,unknown>,kind:ChecklistKind,id:string){
  return kind==="task"?((value.taskId===id||value.id===id)&&(typeof value.done==="boolean"||typeof value.completed==="boolean"||typeof value.taskId==="string")):
    (value.id===id&&(typeof value.checked==="boolean"||typeof value.itemKey==="string"));
}
function localDate(value:unknown,timezone:string){
  if(typeof value!=="string"||!value)return "";
  if(/^\d{4}-\d{2}-\d{2}$/u.test(value))return value;
  const parsed=new Date(value);if(Number.isNaN(parsed.getTime()))return "";
  try{return new Intl.DateTimeFormat("en-CA",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit"}).format(parsed);}catch{return parsed.toISOString().slice(0,10);}
}
function patchTree(value:unknown,kind:ChecklistKind,id:string,patch:ChecklistPatch,server:boolean):unknown{
  if(Array.isArray(value))return value.map((entry)=>patchTree(entry,kind,id,patch,server));
  if(value===null||typeof value!=="object")return value;
  const current=value as Record<string,unknown>;
  let next:Record<string,unknown>=current;
  if(isTarget(current,kind,id)&&(!server||newer(current,patch)))next={...next,...patch};
  for(const [key,child] of Object.entries(next)){const changed=patchTree(child,kind,id,patch,server);if(changed!==child){if(next===current)next={...current};next[key]=changed;}}
  if(Array.isArray(next.items)){
    const items=next.items as Array<Record<string,unknown>>;
    if(kind==="listItem"&&next.aggregate&&typeof next.aggregate==="object")next={...next,aggregate:{outputId:String(next.outputId??""),...selectListProgress(items.map((item)=>({checked:item.checked===true,type:item.type==="sell"?"sell":"buy"})))} };
  }
  if(Array.isArray(next.todoLists)&&Array.isArray(next.lists)){
    const todoLists=next.todoLists as Array<Record<string,unknown>>,lists=next.lists as Array<Record<string,unknown>>;
    const timezone=typeof next.timezone==="string"?next.timezone:"UTC",today=localDate(typeof next.generatedAt==="string"?next.generatedAt:new Date().toISOString(),timezone);
    for(const list of todoLists)if(Array.isArray(list.tasks))for(const task of list.tasks as Array<Record<string,unknown>>)task.overdue=task.done!==true&&Boolean(task.dueDate)&&String(task.dueDate).slice(0,10)<today;
    const openTasks=todoLists.reduce((sum,list)=>sum+((Array.isArray(list.tasks)?list.tasks:[]) as Array<Record<string,unknown>>).filter((task)=>task.done!==true).length,0);
    const allItems=lists.flatMap((list)=>Array.isArray(list.items)?list.items as Array<Record<string,unknown>>:[]);
    const openListItems=allItems.filter((item)=>item.checked!==true).length;
    const counts=next.counts&&typeof next.counts==="object"?next.counts as Record<string,unknown>:{};
    next={...next,counts:{...counts,openTasks,openListItems}};
  }
  const structured=next.structured&&typeof next.structured==="object"?next.structured as Record<string,unknown>:undefined;
  if(next.nodeId==="toDoListGenAgent"&&structured&&Array.isArray(structured.tasks)){
    const items=structured.tasks as Array<Record<string,unknown>>;
    next={...next,markdown:items.length?items.map((task)=>`- [${task.done===true?"x":" "}] ${String(task.task??task.text??"")}${task.owner?` — ${String(task.owner)}`:""}${task.due?` (due ${String(task.due)})`:""}`).join("\n"):"Not mentioned"};
  }
  if(next.nodeId==="listMakerAgent"&&structured&&Array.isArray(structured.items)){
    next={...next,markdown:markdownForList(structured.items as Array<Record<string,unknown>>)};
  }
  return next;
}
function markdownForList(items:Array<Record<string,unknown>>){return ["## Buy",...items.filter((item)=>item.type==="buy").map((item)=>`- [${item.checked===true?"x":" "}] ${String(item.text)}${item.quantity?` (${String(item.quantity)})`:""}`),"","## Sell",...items.filter((item)=>item.type==="sell").map((item)=>`- [${item.checked===true?"x":" "}] ${String(item.text)}${item.quantity?` (${String(item.quantity)})`:""}`)].join("\n");}

export function applyChecklistPatch(queryClient:QueryClient,kind:ChecklistKind,id:string,patch:ChecklistPatch,options:{server?:boolean}={}){
  queryClient.setQueriesData({predicate:(query)=>checklistQueryPredicate(query.queryKey)},(data)=>patchTree(data,kind,id,patch,options.server===true));
}
export function snapshotChecklistCaches(queryClient:QueryClient):ChecklistSnapshot[]{return queryClient.getQueryCache().findAll({predicate:(query)=>checklistQueryPredicate(query.queryKey)}).map((query)=>({queryKey:query.queryKey,data:query.state.data}));}
export function restoreChecklistCaches(queryClient:QueryClient,snapshots:ChecklistSnapshot[]){for(const snapshot of snapshots)queryClient.setQueryData(snapshot.queryKey,snapshot.data);}
