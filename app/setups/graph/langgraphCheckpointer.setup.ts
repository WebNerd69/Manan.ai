import { MongoDBSaver } from "@langchain/langgraph-checkpoint-mongodb";
import { getMongoClient } from "@/setups/db/mongodb.setup";
import { getEnv } from "@/app/config/env.config";

let saverPromise: Promise<MongoDBSaver> | undefined;
export function getLangGraphCheckpointer(): Promise<MongoDBSaver> {
    saverPromise ??= getMongoClient().then(async (client) => {
        const saver = new MongoDBSaver({ client, dbName: getEnv().MONGODB_DATABASE });
        await saver.setup();
        return saver;
    });
    return saverPromise;
}
