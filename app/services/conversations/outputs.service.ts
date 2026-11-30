import { ObjectId } from "mongodb";
import { getConversation } from "@/repositories/conversations.repository";
import { getOutputsForConversation } from "@/repositories/outputs.repository";
import { listTasks } from "@/repositories/tasks.repository";
import { listItemsForOutput, upsertGeneratedListItems } from "@/repositories/listItems.repository";
import { normalizeLegacyList } from "@/services/lists/lists.service";
import { NotFoundError } from "@/types/lib/errors";

type Raw=Record<string,unknown>;
const record=(value:unknown):Raw=>value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Raw:{};
const outputId=(value:unknown)=>value instanceof ObjectId?value.toHexString():String(value??"");
const markdownTasks=(tasks:Raw[])=>tasks.length?tasks.map((task)=>`- [${task.done===true?"x":" "}] ${String(task.task??task.text??"")}${task.owner?` — ${String(task.owner)}`:""}${task.due?` (due ${String(task.due)})`:task.dueDate?` (due ${String(task.dueDate)})`:""}`).join("\n"):"Not mentioned";
const markdownItems=(items:Raw[])=>items.length?["## Buy",...items.filter((item)=>item.type==="buy").map((item)=>`- [${item.checked===true?"x":" "}] ${String(item.text)}${item.quantity?` (${String(item.quantity)})`:""}`),"","## Sell",...items.filter((item)=>item.type==="sell").map((item)=>`- [${item.checked===true?"x":" "}] ${String(item.text)}${item.quantity?` (${String(item.quantity)})`:""}`)].join("\n"):"No buying or selling items were identified.";

export async function getConversationOutputs(userId:string,conversationId:string){
  const conversation=await getConversation(userId,conversationId);
  if(!conversation)throw new NotFoundError("Conversation not found");
  const runId=conversation.activeRunId??conversation.latestRunId;
  const records=await getOutputsForConversation(userId,conversationId,runId);
  const latestByNode=new Map<string,(typeof records)[number]>();
  for(const output of records){const nodeId=String(output.nodeId),prior=latestByNode.get(nodeId);if(!prior||(Number(output.attempt??1)>=Number(prior.attempt??1)))latestByNode.set(nodeId,output);}
  const liveTasks=await listTasks(userId,conversationId);
  const grouped:Record<string,unknown[]>={};
  for(const output of latestByNode.values()){
    const nodeId=String(output.nodeId),id=outputId(output._id),raw=record(output.structured);
    if(nodeId==="toDoListGenAgent"){
      const items=Array.isArray(raw.tasks)?raw.tasks.map(record):[];
      const currentTasks=liveTasks.filter((task)=>task.outputId===id||(!task.outputId&&task.runId===output.runId));
      const mapped=items.map((item)=>{const taskId=String(item.taskId??"");const live=currentTasks.find((task)=>task.taskId===taskId)||currentTasks.find((task)=>task.task.trim().toLocaleLowerCase()===String(item.task??"").trim().toLocaleLowerCase());return{...item,id:live?.id??taskId,done:live?.done??false,completedAt:live?.completedAt??null,version:live?.version??0};});
      grouped[nodeId]=[{...output,outputId:id,structured:{...raw,tasks:mapped},markdown:markdownTasks(mapped)}];
    }else if(nodeId==="listMakerAgent"){
      const generated=normalizeLegacyList(output.structured);
      const generatedItems=await upsertGeneratedListItems({userId,conversationId,outputId:id,items:generated,refreshExisting:false});
      const items=generatedItems.length?generatedItems:await listItemsForOutput(userId,id);
      grouped[nodeId]=[{...output,outputId:id,structured:{items},markdown:markdownItems(items as unknown as Raw[])}];
    }else grouped[nodeId]=[output];
  }
  return grouped;
}
