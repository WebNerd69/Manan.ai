import { readFile } from "node:fs/promises";
import { loadEnvConfig } from "@next/env";
import { createMainGraph } from "@/app/graphs/main.graph";
import { getLangGraphCheckpointer } from "@/app/setups/graph/langgraphCheckpointer.setup";
import { getEnv } from "@/app/config/env.config";
import { closeMongoClient } from "@/app/setups/db/mongodb.setup";

async function main(): Promise<void> {
    loadEnvConfig(process.cwd());
    const env = getEnv();
    if (!env.GEMINI_API_KEY)
        throw new Error("GEMINI_API_KEY is required for real graph runs");
    const requestedFixture = process.argv[2] ?? "classroom";
    const fixtureFiles: Record<string, string> = {
        classroom: "classroom",
        workMeeting: "work-meeting",
        brainstorming: "brainstorming-voice-transcriber",
        voiceTranscriber: "brainstorming-voice-transcriber",
        brainstormingHardware: "brainstorming-hardware-smart-pill-box",
        brainstormingNiche: "brainstorming-niche-competitors",
        brainstormingTechnologies: "brainstorming-multiple-technologies",
        dayToDay: "doctors-appointment-five-medicines",
        doctorsAppointment: "doctors-appointment-five-medicines",
        medicalShop: "pharmacy-indian-brands",
        economic: "day-to-day-economic",
    };
    const fixture = fixtureFiles[requestedFixture];
    if (!fixture) {
        throw new Error(
            "Choose a fixture: classroom, workMeeting, brainstorming, brainstormingHardware, brainstormingNiche, brainstormingTechnologies, dayToDay, doctorsAppointment, medicalShop, or economic",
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
            ...(requestedFixture === "dayToDay" || requestedFixture === "doctorsAppointment" || requestedFixture === "medicalShop" ? { categoryOverride: "dayToDay" as const } : {}),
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

void main().finally(closeMongoClient);
