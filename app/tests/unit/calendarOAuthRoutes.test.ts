import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  createCalendarConnectUrl: vi.fn(),
  finishCalendarConnect: vi.fn(),
  getCalendarConnectReturnOrigin: vi.fn(),
  flushPendingReminders: vi.fn(),
}));

vi.mock("@/app/setups/auth/clerk.setup", () => ({
  requireUser: mocks.requireUser,
}));
vi.mock("@/app/services/calendar/calendarOAuth.service", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/app/services/calendar/calendarOAuth.service")>(),
  createCalendarConnectUrl: mocks.createCalendarConnectUrl,
  finishCalendarConnect: mocks.finishCalendarConnect,
  getCalendarConnectReturnOrigin: mocks.getCalendarConnectReturnOrigin,
}));
vi.mock("@/app/services/reminders/reminders.service", () => ({
  flushPendingReminders: mocks.flushPendingReminders,
}));

import { GET as connectCalendar } from "../../api/calendar/connect/route";
import { GET as calendarCallback } from "../../api/calendar/callback/route";

describe("calendar OAuth routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue("user-42");
    mocks.createCalendarConnectUrl.mockResolvedValue("https://accounts.google.test/oauth");
    mocks.getCalendarConnectReturnOrigin.mockResolvedValue("http://0.0.0.0:3000");
    mocks.finishCalendarConnect.mockResolvedValue("user-42");
    mocks.flushPendingReminders.mockResolvedValue(undefined);
  });

  it("stores the origin that started the Calendar connection", async () => {
    const response = await connectCalendar(new Request("http://0.0.0.0:3000/api/calendar/connect"));

    expect(response.status).toBe(200);
    expect(mocks.createCalendarConnectUrl).toHaveBeenCalledWith("user-42", "http://localhost:3000");
  });

  it("redirects OAuth callbacks to the origin that started the connection", async () => {
    const response = await calendarCallback(
      new Request("http://0.0.0.0:3000/api/calendar/callback?code=oauth-code&state=state-1"),
    );

    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/reminders?calendar=connected",
    );
  });

  it("uses the initiating origin for callback failures too", async () => {
    mocks.finishCalendarConnect.mockRejectedValue(new Error("OAuth exchange failed"));

    const response = await calendarCallback(
      new Request("http://0.0.0.0:3000/api/calendar/callback?code=oauth-code&state=state-1"),
    );

    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/reminders?calendar=error",
    );
  });

  it("falls back to the configured callback host for older OAuth states", async () => {
    mocks.getCalendarConnectReturnOrigin.mockResolvedValue(undefined);

    const response = await calendarCallback(
      new Request("http://0.0.0.0:3000/api/calendar/callback?code=oauth-code&state=state-1"),
    );

    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/reminders?calendar=connected",
    );
  });

  it("does not report a Calendar connection failure when only reminder flushing fails", async () => {
    mocks.flushPendingReminders.mockRejectedValue(new Error("Google Calendar unavailable"));

    const response = await calendarCallback(
      new Request("http://0.0.0.0:3000/api/calendar/callback?code=oauth-code&state=state-1"),
    );

    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/reminders?calendar=connected",
    );
  });
});
