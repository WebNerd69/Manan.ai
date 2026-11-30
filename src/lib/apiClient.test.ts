// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest } from "@src/lib/apiClient";
import { z } from "zod";

describe("apiRequest error mapping", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("preserves an active run id from a 409 response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "RUN_ALREADY_ACTIVE", message: "An active run exists" }, runId: "run-42" }), { status: 409, headers: { "content-type": "application/json" } })));
    await expect(apiRequest("/api/conversations/c1/run", z.unknown(), { method: "POST", body: "{}" })).rejects.toMatchObject({ status: 409, code: "RUN_ALREADY_ACTIVE", runId: "run-42", message: "An active run exists" } satisfies Partial<ApiError>);
  });

  it("maps KEY_NOT_SET responses to the setup notice state", async () => {
    const onNotice = vi.fn();
    window.addEventListener("manan:key-not-set", onNotice, { once: true });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "KEY_NOT_SET", message: "Google API key not set.", feature: "gemini", envVars: ["GEMINI_API_KEY"] } }), { status: 503, headers: { "content-type": "application/json" } })));
    await expect(apiRequest("/api/chatAgent", z.unknown(), { method: "POST", body: "{}" })).rejects.toMatchObject({ code: "KEY_NOT_SET", feature: "gemini", message: "Google API key not set." } satisfies Partial<ApiError>);
    expect(onNotice).toHaveBeenCalledOnce();
    expect((onNotice.mock.calls[0]?.[0] as CustomEvent).detail).toMatchObject({ feature: "gemini", message: "Google API key not set." });
  });
});
