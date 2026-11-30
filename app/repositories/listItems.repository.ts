import { createHash } from "node:crypto";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import type { LiveListItem } from "@/app/types/checklists";

export type ListItemDocument = { id:string; userId:string; conversationId:string; outputId:string; itemKey:string; text:string; quantity?:string|number; type:"buy"|"sell"; checked:boolean; checkedAt?:Date|null; version:number; updatedAt:Date; createdAt:Date };
export type GeneratedListEntry = { text:string; quantity?:string|number; type:"buy"|"sell" };
const digest = (value:string) => createHash("sha256").update(value).digest("hex");
const normalize = (text:string) => text.normalize("NFKC").trim().toLocaleLowerCase().replace(/\s+/gu," ");

export function buildListItemIdentity(conversationId:string,item:GeneratedListEntry) {
  const itemKey=digest(`${conversationId}\n${item.type}\n${normalize(item.text)}`);
  return { itemKey,id:digest(`${conversationId}\n${itemKey}`) };
}
function toLiveItem(item:ListItemDocument):LiveListItem { return { id:item.id,conversationId:item.conversationId,outputId:item.outputId,itemKey:item.itemKey,text:item.text,...(item.quantity!==undefined?{quantity:item.quantity}:{}),type:item.type,checked:item.checked??false,checkedAt:item.checkedAt?.toISOString()??null,version:item.version??0,updatedAt:item.updatedAt.toISOString() }; }

export async function upsertGeneratedListItems(input:{userId:string;conversationId:string;outputId:string;items:GeneratedListEntry[];refreshExisting?:boolean}) {
  const db=await getMongoDb(), collection=db.collection<ListItemDocument>("listItems"), now=new Date(), itemKeys:string[]=[];
  for(const item of input.items) {
    const identity=buildListItemIdentity(input.conversationId,item); itemKeys.push(identity.itemKey);
    const filter={userId:input.userId,conversationId:input.conversationId,itemKey:identity.itemKey};
    if(input.refreshExisting===false){
      await collection.updateOne(filter,{ $set:{outputId:input.outputId},$setOnInsert:{...identity,userId:input.userId,conversationId:input.conversationId,text:item.text.trim(),...(item.quantity!==undefined?{quantity:item.quantity}:{}),type:item.type,checked:false,checkedAt:null,version:0,createdAt:now,updatedAt:now} },{upsert:true});
    }else{
      await collection.updateOne(filter,{ $set:{...identity,outputId:input.outputId,text:item.text.trim(),...(item.quantity!==undefined?{quantity:item.quantity}:{}),type:item.type,updatedAt:now},...(item.quantity===undefined?{$unset:{quantity:""}}:{}),$setOnInsert:{userId:input.userId,conversationId:input.conversationId,checked:false,checkedAt:null,version:0,createdAt:now} },{upsert:true});
    }
  }
  await collection.deleteMany({userId:input.userId,conversationId:input.conversationId,itemKey:{$nin:itemKeys}});
  return listItemsForOutput(input.userId,input.outputId);
}

export async function listItemsForOutput(userId:string,outputId:string):Promise<LiveListItem[]> {
  const db=await getMongoDb(), rows=await db.collection<ListItemDocument>("listItems").find({userId,outputId}).sort({type:1,text:1}).toArray();
  return rows.map(toLiveItem);
}

export async function listItemsForOutputs(userId:string,outputIds:string[]):Promise<LiveListItem[]> {
  if(!outputIds.length)return [];
  const db=await getMongoDb(), rows=await db.collection<ListItemDocument>("listItems").find({userId,outputId:{$in:outputIds}}).toArray();
  return rows.map(toLiveItem);
}

export async function getListItem(userId:string,id:string):Promise<ListItemDocument|null> {
  const db=await getMongoDb(); return db.collection<ListItemDocument>("listItems").findOne({userId,id});
}
export function toLiveListItem(item:ListItemDocument):LiveListItem{return toLiveItem(item);}

export async function updateListItemChecked(userId:string,id:string,checked:boolean,expectedVersion?:number):Promise<ListItemDocument|null> {
  const db=await getMongoDb(),collection=db.collection<ListItemDocument>("listItems"),current=await collection.findOne({userId,id});
  if(!current)return null;
  const version=current.version??0;
  if(expectedVersion!==undefined&&expectedVersion!==version)return null;
  if(current.checked===checked)return current;
  const now=new Date(),condition=current.version===undefined?{version:{$exists:false}}:{version};
  return await collection.findOneAndUpdate({userId,id,...condition},{ $set:{checked,checkedAt:checked?now:null,updatedAt:now},$inc:{version:1} },{returnDocument:"after"})??null;
}

export async function getListAggregate(userId:string,outputId:string) {
  const items=await listItemsForOutput(userId,outputId);
  const count=(type:"buy"|"sell")=>{const typed=items.filter((item)=>item.type===type),checkedCount=typed.filter((item)=>item.checked).length;return{checkedCount,openCount:typed.length-checkedCount};};
  const checkedCount=items.filter((item)=>item.checked).length;
  return {outputId,checkedCount,openCount:items.length-checkedCount,buy:count("buy"),sell:count("sell")};
}
