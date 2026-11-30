import { beforeEach,describe,expect,it,vi } from "vitest";
const memory=vi.hoisted(()=>({rows:[] as any[]}));
const database=vi.hoisted(()=>({collection:vi.fn(()=>({updateOne:vi.fn(async(filter:any,update:any)=>{let row=memory.rows.find((value)=>value.userId===filter.userId&&value.conversationId===filter.conversationId&&value.itemKey===filter.itemKey);if(!row){row={...(update.$setOnInsert??{}),...update.$set};memory.rows.push(row);}else Object.assign(row,update.$set??{});}),deleteMany:vi.fn(async(filter:any)=>{memory.rows=memory.rows.filter((row)=>!(row.userId===filter.userId&&row.conversationId===filter.conversationId&&!(filter.itemKey.$nin as string[]).includes(row.itemKey)));}),find:vi.fn((filter:any)=>({sort(){return this;},toArray:async()=>memory.rows.filter((row)=>row.userId===filter.userId&&row.outputId===filter.outputId)}))}))}));
vi.mock("@/setups/db/mongodb.setup",()=>({getMongoDb:vi.fn(async()=>database)}));
import { buildListItemIdentity,upsertGeneratedListItems } from "./listItems.repository";

describe("list item persistence",()=>{
 beforeEach(()=>{memory.rows=[];});
 it("uses stable normalized identities and preserves checked state across a regenerated output",async()=>{
  const entry={text:"  Oat   Milk ",type:"buy" as const};
  expect(buildListItemIdentity("c1",entry).itemKey).toBe(buildListItemIdentity("c1",{text:"oat milk",type:"buy"}).itemKey);
  await upsertGeneratedListItems({userId:"owner-a",conversationId:"c1",outputId:"old-output",items:[entry]});
  memory.rows[0].checked=true;memory.rows[0].checkedAt=new Date();memory.rows[0].version=1;
  memory.rows.push({...memory.rows[0],id:"stale",itemKey:"old-key",text:"Removed item"});
  const rows=await upsertGeneratedListItems({userId:"owner-a",conversationId:"c1",outputId:"new-output",items:[{text:"oat milk",type:"buy"}]});
  expect(memory.rows).toHaveLength(1);expect(rows[0]).toMatchObject({outputId:"new-output",checked:true,version:1});
 });
});
