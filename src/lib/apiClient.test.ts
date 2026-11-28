import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest } from "@src/lib/apiClient";
import { z } from "zod";

describe("apiRequest error mapping", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("preserves an active run id from a 409 response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "RUN_ALREADY_ACTIVE", message: "An active run exists" }, runId: "run-42" }), { status: 409, headers: { "content-type": "application/json" } })));
    await expect(apiRequest("/api/conversations/c1/run", z.unknown(), { method: "POST", body: "{}" })).rejects.toMatchObject({ status: 409, code: "RUN_ALREADY_ACTIVE", runId: "run-42", message: "An active run exists" } satisfies Partial<ApiError>);
  });
});
