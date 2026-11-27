import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import { POST } from "../../api/conversations/[id]/run/route";
import { GET } from "../../api/conversations/[id]/run/stream/route";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getConversation: vi.fn(),
  getMongoDb: vi.fn(),
  executeRun: vi.fn(),
  listRunEventsAfter: vi.fn(),
}));

vi.mock("@/setups/auth/clerk.setup", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/repositories/conversations.repository", () => ({ getConversation: mocks.getConversation }));
vi.mock("@/setups/db/mongodb.setup", () => ({ getMongoDb: mocks.getMongoDb }));
vi.mock("@/services/runs/runExecution.service", () => ({ executeRun: mocks.executeRun }));
vi.mock("@/services/runs/runEvents.service", () => ({ listRunEventsAfter: mocks.listRunEventsAfter }));

const conversationId = new ObjectId().toHexString();
const conversation = {
  _id: new ObjectId(conversationId),
  userId: "user-1",
  status: "created",
  outputLanguage: "English",
  userTimezone: "Asia/Kolkata",
  recordedAt: new Date("2026-01-01T00:00:00.000Z"),
  transcript: { text: "A sufficiently long transcript." },
};

describe("conversation run routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue("user-1");
    mocks.getConversation.mockResolvedValue(conversation);
    mocks.executeRun.mockResolvedValue(undefined);
    mocks.getMongoDb.mockResolvedValue({
      collection: (name: string) => name === "conversations"
        ? { updateOne: vi.fn().mockResolvedValue({ modifiedCount: 1 }) }
        : { insertOne: vi.fn().mockResolvedValue({ insertedId: new ObjectId() }), findOne: vi.fn().mockResolvedValue(null) },
    });
  });

  it("claims a run and returns a JSON 202 before execution finishes", async () => {
    const response = await POST(
      new Request("http://localhost/api/conversations/run", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }),
      { params: Promise.resolve({ id: conversationId }) },
    );
    const body = await response.json() as { runId: string; status: string };

    expect(response.status).toBe(202);
    expect(body.status).toBe("running");
    expect(body.runId).toBeTruthy();
    expect(mocks.executeRun).toHaveBeenCalledWith(expect.objectContaining({ userId: "user-1", conversationId, runId: body.runId, resume: false }));
  });

  it("returns 409 and the current run ID when the conversation lock is held", async () => {
    const current = { ...conversation, status: "running", activeRunId: "run-existing" };
    mocks.getConversation.mockResolvedValueOnce(conversation).mockResolvedValueOnce(current);
    mocks.getMongoDb.mockResolvedValue({
      collection: () => ({ updateOne: vi.fn().mockResolvedValue({ modifiedCount: 0 }) }),
    });

    const response = await POST(
      new Request("http://localhost/api/conversations/run", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }),
      { params: Promise.resolve({ id: conversationId }) },
    );
    const body = await response.json() as { runId: string };

    expect(response.status).toBe(409);
    expect(body.runId).toBe("run-existing");
    expect(mocks.executeRun).not.toHaveBeenCalled();
  });

  it("replays only events after Last-Event-ID and closes after a completed run", async () => {
    mocks.getMongoDb.mockResolvedValue({
      collection: () => ({ findOne: vi.fn().mockResolvedValue({ status: "completed" }) }),
    });
    mocks.listRunEventsAfter.mockResolvedValue([
      { eventId: 9, type: "run:completed", payload: { runId: "run-1", status: "completed", outputs: [] } },
    ]);

    const response = await GET(
      new Request("http://localhost/api/conversations/run/stream?runId=run-1", { headers: { "Last-Event-ID": "8" } }),
      { params: Promise.resolve({ id: conversationId }) },
    );
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).toContain("id: 9\nevent: run:completed");
    expect(mocks.listRunEventsAfter).toHaveBeenCalledWith({ userId: "user-1", conversationId, runId: "run-1", eventId: 8 });
  });
});
