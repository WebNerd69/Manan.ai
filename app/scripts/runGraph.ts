import { readFile } from "node:fs/promises";
import { createMainGraph } from "@/app/graphs/main.graph";
import { getLangGraphCheckpointer } from "@/app/setups/graph/langgraphCheckpointer.setup";
import { getEnv } from "@/app/config/env.config";

async function main(): Promise<void> {
    const env = getEnv();
    if (!env.GEMINI_API_KEY)
        throw new Error("GEMINI_API_KEY is required for real graph runs");
    const fixture = process.argv[2] ?? "classroom";
    if (!/^(classroom|workMeeting|brainstorming|dayToDay)$/u.test(fixture)) {
        throw new Error(
            "Choose a fixture: classroom, workMeeting, brainstorming, or dayToDay",
        );
    }
    const transcript = await readFile(
        new URL(`../tests/fixtures/transcripts/${fixture}.txt`, import.meta.url),
        "utf8",
    );
    const graph = await createMainGraph({
        checkpointer: await getLangGraphCheckpointer(),
    });
    const runId = crypto.randomUUID();
    const result = await graph.invoke(
        {
            userId: process.env.MANAN_TEST_USER_ID ?? "local-runner",
            conversationId: `fixture-${runId}`,
            runId,
            transcript: { text: transcript, segments: [], language: "en" },
            outputLanguage: "English",
            userTimezone: "Asia/Kolkata",
            recordedAt: new Date().toISOString(),
            status: "running",
        },
        { configurable: { thread_id: `fixture-${runId}` } },
    );
    for (const [nodeId, output] of Object.entries(result.agentOutputs))
        console.log(`\n## ${nodeId}\n${output.markdown}`);
}

void main();
