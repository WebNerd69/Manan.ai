import { getMongoDb } from "@/setups/db/mongodb.setup";
import { listCurrentListOutputs } from "@/repositories/outputs.repository";
import { upsertGeneratedListItems } from "@/repositories/listItems.repository";
import { normalizeLegacyList } from "@/services/lists/lists.service";

async function main(){
  const db=await getMongoDb();
  const users=await db.collection("outputs").distinct("userId",{nodeId:"listMakerAgent"});
  let listCount=0,itemCount=0;
  for(const userId of users){
    if(typeof userId!=="string")continue;
    const outputs=await listCurrentListOutputs(userId);
    for(const {output} of outputs){
      const items=normalizeLegacyList(output.structured);
      await upsertGeneratedListItems({userId,conversationId:String(output.conversationId),outputId:output._id?.toString?.()??String(output._id),items});
      listCount+=1;itemCount+=items.length;
    }
  }
  process.stdout.write(`Backfilled ${itemCount} list items across ${listCount} current lists.\n`);
}
void main();
