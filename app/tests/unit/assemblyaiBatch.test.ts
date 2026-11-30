import { afterEach, describe, expect, it, vi } from "vitest";
import { submitBatchTranscription, getBatchTranscription } from "@/services/transcription/assemblyaiBatch.service";

const mocks = vi.hoisted(() => ({ getMongoDb: vi.fn() }));
vi.mock("@/config/env.config", () => ({ getEnv: () => ({ ASSEMBLYAI_API_KEY: "test-secret" }), isSet: (value: string) => Boolean(value) }));
vi.mock("@/setups/db/mongodb.setup", () => ({ getMongoDb: mocks.getMongoDb }));

const originalAssemblyKey = process.env.ASSEMBLYAI_API_KEY;
afterEach(() => {
  vi.unstubAllGlobals();
  if (originalAssemblyKey === undefined) delete process.env.ASSEMBLYAI_API_KEY; else process.env.ASSEMBLYAI_API_KEY = originalAssemblyKey;
});

describe("AssemblyAI batch transcription", () => {
  it("uploads audio directly to AssemblyAI and stores only the job reference", async () => {
    process.env.ASSEMBLYAI_API_KEY = "test-secret";
    const insertOne = vi.fn().mockResolvedValue({ insertedId: "job-doc" });
    mocks.getMongoDb.mockResolvedValue({ collection: () => ({ insertOne }) });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ upload_url: "https://cdn.assemblyai.com/upload/test" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "provider-transcript-1", status: "queued" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await submitBatchTranscription({
      userId: "user-1",
      file: new File([new Uint8Array([1, 2, 3])], "speech.webm", { type: "audio/webm" }),
      languageCodes: ["bn", "en"],
      keyterms: ["Manan AI"],
      languageDetection: true,
    });

    expect(result.status).toBe("queued");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const uploadInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(uploadInit.headers).toMatchObject({ authorization: "test-secret", "content-type": "application/octet-stream" });
    const submitInit = fetchMock.mock.calls[1]?.[1] as RequestInit;
    expect(JSON.parse(String(submitInit.body))).toMatchObject({
      audio_url: "https://cdn.assemblyai.com/upload/test",
      speech_models: ["assemblyai-stt-3-7", "universal-2"],
      language_detection: true,
      language_detection_options: { expected_languages: ["bn", "en"] },
      keyterms_prompt: ["Manan AI"],
    });
    const stored = insertOne.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(stored).toMatchObject({ userId: "user-1", providerTranscriptId: "provider-transcript-1", status: "queued" });
    expect(stored).not.toHaveProperty("audio");
  });

  it("returns normalized word segments and the detected language when complete", async () => {
    process.env.ASSEMBLYAI_API_KEY = "test-secret";
    const job = { _id: "db-job", userId: "user-1", jobId: "fce2e473-137b-488c-8c97-671fc5c5c71a", providerTranscriptId: "provider-1", status: "processing" };
    const updateOne = vi.fn().mockResolvedValue({ modifiedCount: 1 });
    mocks.getMongoDb.mockResolvedValue({ collection: () => ({ findOne: vi.fn().mockResolvedValue(job), updateOne }) });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      id: "provider-1", status: "completed", text: "Hola mundo", language_code: "es",
      words: [
        { text: "Hola", start: 0, end: 240, confidence: 0.92 },
        { text: "mundo", start: 260, end: 520, confidence: 0.88 },
      ],
    }), { status: 200 })));

    const result = await getBatchTranscription("user-1", job.jobId);

    expect(result).toMatchObject({
      jobId: job.jobId,
      status: "completed",
      transcript: {
        text: "Hola mundo",
        language: "es",
        detectedLanguages: ["es"],
        quality: "good",
        segments: [
          { text: "Hola", startMs: 0, endMs: 240, confidence: 0.92 },
          { text: "mundo", startMs: 260, endMs: 520, confidence: 0.88 },
        ],
      },
    });
    expect(updateOne).toHaveBeenCalledWith(expect.objectContaining({ _id: "db-job", userId: "user-1" }), expect.objectContaining({ $set: expect.objectContaining({ status: "completed" }) }));
  });
});
