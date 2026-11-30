import { ObjectId } from "mongodb";
import { getMongoDb } from "@/app/setups/db/mongodb.setup";
import type { AgentOutput } from "@/app/graphs/state";
import { z } from "zod";
import { upsertGeneratedTasks } from "@/repositories/tasks.repository";
import { upsertGeneratedListItems } from "@/repositories/listItems.repository";
import { ListMakerStructuredSchema } from "@/agents/dayToDay/listMaker/listMaker.schema";

const GeneratedTasksSchema = z.object({ tasks: z.array(z.object({ taskId: z.string().optional(), task: z.string(), owner: z.string().optional(), due: z.string().optional() })) });

export async function saveAgentOutput(input: {
    userId: string;
    conversationId: string;
    runId: string;
    category?: string;
    output: AgentOutput;
    needsReview?: boolean;
}): Promise<string> {
    const db = await getMongoDb();
    const filter = {
        userId: input.userId,
        conversationId: input.conversationId,
        nodeId: input.output.nodeId,
        attempt: input.output.attempt,
    };
    const result = await db.collection("outputs").findOneAndUpdate(
        filter,
        {
            $set: {
                ...input.output,
                ...(input.category ? { category: input.category } : {}),
                runId: input.runId,
                needsReview: input.needsReview ?? false,
                updatedAt: new Date(),
            },
            $setOnInsert: { createdAt: new Date() },
        },
        { upsert: true, returnDocument: "after" },
    );
    const id = result?._id;
    if (!id) throw new Error("Failed to persist agent output");
    const outputId = id instanceof ObjectId ? id.toHexString() : String(id);
    if (input.output.nodeId === "toDoListGenAgent") {
        const parsed = GeneratedTasksSchema.safeParse(input.output.structured);
        if (parsed.success) await upsertGeneratedTasks({ userId: input.userId, conversationId: input.conversationId, runId: input.runId, outputId, tasks: parsed.data.tasks });
    }
    if (input.output.nodeId === "listMakerAgent") {
        const parsed = ListMakerStructuredSchema.safeParse(input.output.structured);
        if (parsed.success) await upsertGeneratedListItems({ userId: input.userId, conversationId: input.conversationId, outputId, items: parsed.data.items });
    }
    return outputId;
}

export async function getOutputsForConversation(userId: string, conversationId: string, runId?: string) {
    const db = await getMongoDb();
    return db
        .collection("outputs")
        .find({ userId, conversationId, ...(runId ? { runId } : {}) })
        .sort({ createdAt: 1 })
        .toArray();
}

export async function listCurrentListOutputs(userId:string,conversationId?:string) {
    const db=await getMongoDb();
    if(conversationId&&!ObjectId.isValid(conversationId))return [];
    const conversationFilter={userId,...(conversationId&&ObjectId.isValid(conversationId)?{_id:new ObjectId(conversationId)}:{})};
    const conversations=await db.collection("conversations").find(conversationFilter).project({ _id:1,title:1,category:1,createdAt:1,latestRunId:1,"transcript.text":1 }).toArray();
    const byId=new Map(conversations.map((conversation)=>[String(conversation._id),conversation]));
    const runIds=conversations.flatMap((conversation)=>typeof conversation.latestRunId==="string"?[conversation.latestRunId]:[]);
    if(!runIds.length)return [];
    const outputs=await db.collection("outputs").find({userId,nodeId:"listMakerAgent",runId:{$in:runIds}}).sort({attempt:-1,updatedAt:-1}).toArray();
    const selected=new Map<string,typeof outputs[number]>();
    for(const output of outputs){const conversationKey=String(output.conversationId),conversation=byId.get(conversationKey);if(!conversation||output.runId!==conversation.latestRunId)continue;if(!selected.has(conversationKey))selected.set(conversationKey,output);}
    return [...selected.entries()].flatMap(([id,output])=>{const conversation=byId.get(id);return conversation?[{output,conversation}]:[];});
}
