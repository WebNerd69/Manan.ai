import { z } from "zod";
import { ListMakerStructuredSchema } from "@/agents/dayToDay/listMaker/listMaker.schema";
import { ConflictError, NotFoundError } from "@/types/lib/errors";
import { listCurrentListOutputs } from "@/repositories/outputs.repository";
import { getListAggregate, getListItem, listItemsForOutput, toLiveListItem, updateListItemChecked, upsertGeneratedListItems, type GeneratedListEntry } from "@/repositories/listItems.repository";

const EntrySchema=z.object({text:z.string().trim().min(1),quantity:z.union([z.string(),z.number()]).optional(),type:z.enum(["buy","sell"])});
export function normalizeLegacyList(structured:unknown){
  const raw=z.record(z.string(),z.unknown()).safeParse(structured);
  if(!raw.success)return [] as GeneratedListEntry[];
  const value=raw.data;
  const combined:unknown[]=[];
  if(Array.isArray(value.items))combined.push(...value.items);
  for(const [type,names] of [["buy",["buy","buys","buyItems","buying","toBuy"]],["sell",["sell","sells","sellItems","selling","toSell"]]] as const){
    for(const name of names){const items=value[name];if(Array.isArray(items))combined.push(...items.map((entry)=>({...(typeof entry==="object"&&entry!==null?entry as Record<string,unknown>:{text:entry}),type})));}
  }
  const normalized=combined.flatMap((entry)=>{const obj=z.record(z.string(),z.unknown()).safeParse(entry);if(!obj.success)return[];const rawType=String(obj.data.type??obj.data.action??"").toLocaleLowerCase();const type=rawType.includes("sell")?"sell":rawType.includes("buy")?"buy":undefined;const text=obj.data.text??obj.data.item??obj.data.name;if(!type||typeof text!=="string")return[];return[{text,...(typeof obj.data.quantity==="string"||typeof obj.data.quantity==="number"?{quantity:obj.data.quantity}:{}),type}];});
  const parsed=ListMakerStructuredSchema.safeParse({items:normalized});
  return parsed.success?parsed.data.items:[];
}
const asDate=(value:unknown)=>value instanceof Date?value:new Date(String(value??""));
const toId=(value:unknown)=>typeof value==="object"&&value!==null&&"toHexString" in value&&typeof value.toHexString==="function"?value.toHexString():String(value??"");

export const listsService={
  async list(userId:string,filters:{conversationId?:string;from?:Date;to?:Date}){
    const outputs=await listCurrentListOutputs(userId,filters.conversationId);
    const lists=[];
    for(const {output,conversation} of outputs){
      const generatedAt=asDate(output.updatedAt??output.createdAt);
      if(filters.from&&generatedAt<filters.from||filters.to&&generatedAt>filters.to)continue;
      const outputId=toId(output._id),conversationId=String(output.conversationId),items=normalizeLegacyList(output.structured);
      const liveItems=await upsertGeneratedListItems({userId,conversationId,outputId,items,refreshExisting:false});
      const title=typeof conversation.title==="string"&&conversation.title.trim()?conversation.title.trim():String(conversation.transcript?.text??"Conversation").trim().split(/\s+/u).slice(0,9).join(" ")||"Conversation";
      lists.push({conversationId,outputId,title,createdAt:generatedAt.toISOString(),items:liveItems,aggregate:await getListAggregate(userId,outputId)});
    }
    return lists;
  },
  async setChecked(userId:string,id:string,checked:boolean,version?:number){
    const current=await getListItem(userId,id);
    if(!current)throw new NotFoundError("List item not found");
    const currentVersion=current.version??0;
    if(version!==undefined&&version!==currentVersion)throw new ConflictError();
    const updated=current.checked===checked?current:await updateListItemChecked(userId,id,checked,currentVersion);
    if(!updated){const latest=await getListItem(userId,id);if(!latest)throw new NotFoundError("List item not found");if(latest.checked!==checked)throw new ConflictError();return {item:toLiveListItem(latest),aggregate:await getListAggregate(userId,current.outputId)};}
    return {item:toLiveListItem(updated),aggregate:await getListAggregate(userId,current.outputId)};
  },
};
