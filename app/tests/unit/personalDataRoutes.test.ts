import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getTasks } from "../../api/tasks/route";
import { PATCH as patchTask } from "../../api/tasks/[id]/route";
import { GET as getSettings, PATCH as patchSettings } from "../../api/settings/route";
import { GET as getChatSessions } from "../../api/chat/sessions/route";
import { GET as getChatMessages } from "../../api/chat/sessions/[sessionId]/messages/route";
import { GET as getCalendarStatus } from "../../api/calendar/status/route";
import { GET as getReminders } from "../../api/reminders/route";
import { GET as getConversationOutputs } from "../../api/conversations/[id]/outputs/route";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  listTasks: vi.fn(),
  setTaskDone: vi.fn(),
  listReminders: vi.fn(),
  getUserSettings: vi.fn(),
  updateUserSettings: vi.fn(),
  getMongoDb: vi.fn(),
  getConversation: vi.fn(),
  getOutputsForConversation: vi.fn(),
  getConversationOutputs: vi.fn(),
}));

vi.mock("@/setups/auth/clerk.setup", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/services/tasks/tasks.service", () => ({ tasksService: { list: mocks.listTasks, setDone: mocks.setTaskDone } }));
vi.mock("@/app/services/reminders/reminders.service", () => ({ listReminders: mocks.listReminders }));
vi.mock("@/repositories/settings.repository", () => ({ getUserSettings: mocks.getUserSettings, updateUserSettings: mocks.updateUserSettings }));
vi.mock("@/setups/db/mongodb.setup", () => ({ getMongoDb: mocks.getMongoDb }));
vi.mock("@/repositories/conversations.repository", () => ({ getConversation: mocks.getConversation }));
vi.mock("@/repositories/outputs.repository", () => ({ getOutputsForConversation: mocks.getOutputsForConversation }));
vi.mock("@/services/conversations/outputs.service", () => ({ getConversationOutputs: mocks.getConversationOutputs }));

describe("personal data routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue("user-42");
  });

  it("lists tasks with the authenticated user and optional conversation scope", async () => {
    mocks.listTasks.mockResolvedValue([{ taskId: "t1", task: "Send notes" }]);
    const response = await getTasks(new Request("http://localhost/api/tasks?conversationId=0123456789abcdef01234567"));

    expect(response.status).toBe(200);
    expect(mocks.listTasks).toHaveBeenCalledWith("user-42", "0123456789abcdef01234567");
    expect(await response.json()).toMatchObject({ tasks: [{ taskId: "t1" }] });
  });

  it("scopes task patches to the authenticated user", async () => {
    mocks.setTaskDone.mockResolvedValue({ task: { id: "t1", done: true, version: 1 }, aggregate: { doneCount: 1, openCount: 0 } });
    const response = await patchTask(new Request("http://localhost/api/tasks/t1", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ done: true }) }), { params: Promise.resolve({ id: "t1" }) });

    expect(response.status).toBe(200);
    expect(mocks.setTaskDone).toHaveBeenCalledWith("user-42", "t1", true, undefined);
  });

  it("loads and saves preferences for the authenticated user", async () => {
    mocks.getUserSettings.mockResolvedValue({ outputLanguage: "English", timezone: "Asia/Kolkata", spokenLanguages: [], keyterms: [] });
    mocks.updateUserSettings.mockResolvedValue({ outputLanguage: "Hindi", timezone: "Asia/Kolkata", spokenLanguages: ["hi"], keyterms: ["Manan"] });
    const getResponse = await getSettings();
    const patchResponse = await patchSettings(new Request("http://localhost/api/settings", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ outputLanguage: "Hindi", spokenLanguages: ["hi"], keyterms: ["Manan"] }) }));

    expect(getResponse.status).toBe(200);
    expect(patchResponse.status).toBe(200);
    expect(mocks.getUserSettings).toHaveBeenCalledWith("user-42");
    expect(mocks.updateUserSettings).toHaveBeenCalledWith("user-42", { outputLanguage: "Hindi", spokenLanguages: ["hi"], keyterms: ["Manan"] });
  });

  it("rejects invalid timezones", async () => {
    const response = await patchSettings(new Request("http://localhost/api/settings", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ timezone: "Mars/Olympus" }) }));

    expect(response.status).toBe(400);
    expect(mocks.updateUserSettings).not.toHaveBeenCalled();
  });

  it("returns only the authenticated user's Calendar connection status", async () => {
    const findOne = vi.fn().mockResolvedValue({ _id: "credential-1" });
    mocks.getMongoDb.mockResolvedValue({ collection: () => ({ findOne }) });

    const response = await getCalendarStatus();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ connected: true });
    expect(findOne).toHaveBeenCalledWith({ userId: "user-42" }, { projection: { _id: 1 } });
  });

  it("can list reminders scoped to a conversation and rejects malformed IDs", async () => {
    mocks.listReminders.mockResolvedValue([{ title: "Review notes" }]);
    const response = await getReminders(new Request("http://localhost/api/reminders?conversationId=0123456789abcdef01234567"));
    const malformed = await getReminders(new Request("http://localhost/api/reminders?conversationId=not-an-id"));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ reminders: [{ title: "Review notes" }] });
    expect(mocks.listReminders).toHaveBeenCalledWith("user-42", "0123456789abcdef01234567");
    expect(malformed.status).toBe(400);
  });

  it("returns outputs only for the active run, falling back to the latest run", async () => {
    const conversationId = "0123456789abcdef01234567";
    mocks.getConversation.mockResolvedValue({ activeRunId: "run-active", latestRunId: "run-old" });
    mocks.getConversationOutputs.mockResolvedValue({ summaryGenAgent: [{ nodeId: "summaryGenAgent", title: "Summary", markdown: "Current", attempt: 2 }] });

    const response = await getConversationOutputs(new Request(`http://localhost/api/conversations/${conversationId}/outputs`), { params: Promise.resolve({ id: conversationId }) });
    const body = await response.json();

    expect(body).toMatchObject({ summaryGenAgent: [{ markdown: "Current", attempt: 2 }] });
    expect(body.summaryGenAgent).toHaveLength(1);
    expect(response.status).toBe(200);
    expect(mocks.getConversationOutputs).toHaveBeenCalledWith("user-42", conversationId);

    mocks.getConversation.mockResolvedValue({ latestRunId: "run-finished" });
    await getConversationOutputs(new Request(`http://localhost/api/conversations/${conversationId}/outputs`), { params: Promise.resolve({ id: conversationId }) });
    expect(mocks.getConversationOutputs).toHaveBeenLastCalledWith("user-42", conversationId);
  });

  it("scopes chat session and message history queries by the authenticated user", async () => {
    const chatHistory = [{ sessionId: "s1", role: "assistant", content: "Hello", createdAt: new Date() }];
    const findOne = vi.fn().mockResolvedValue(null);
    const find = vi.fn((filter: { type?: unknown }) => {
      const rows = filter.type === "session" ? [{ sessionId: "s1", title: "A title", updatedAt: new Date(), lastMessagePreview: "Hello" }] : chatHistory;
      const cursor = { toArray: vi.fn().mockResolvedValue(rows), project: () => ({ toArray: vi.fn().mockResolvedValue(rows) }) };
      return { sort: () => ({ limit: () => cursor }) };
    });
    mocks.getMongoDb.mockResolvedValue({ collection: () => ({ findOne, find }) });

    const sessionsResponse = await getChatSessions(new Request("http://localhost/api/chat/sessions"));
    const messagesResponse = await getChatMessages(new Request("http://localhost/api/chat/sessions/s1/messages"), { params: Promise.resolve({ sessionId: "s1" }) });

    expect(sessionsResponse.status).toBe(200);
    expect(find).toHaveBeenCalledWith({ userId: "user-42", type: "session" });
    expect((await sessionsResponse.json()).sessions[0]).not.toHaveProperty("content");
    expect(findOne).toHaveBeenCalledWith({ sessionId: "s1", userId: { $ne: "user-42" } }, { projection: { _id: 1 } });
    expect(find).toHaveBeenCalledWith({ userId: "user-42", sessionId: "s1", type: { $ne: "session" } });
    expect((await messagesResponse.json()).messages).toHaveLength(1);
  });
});
