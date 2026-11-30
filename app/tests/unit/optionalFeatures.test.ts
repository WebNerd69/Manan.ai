import { createServer } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as health } from "@/app/api/health/route";
import { featureEnvVars, type Feature } from "@/app/config/features.config";
import { requireUser } from "@/app/setups/auth/clerk.setup";
import { attachSocketIo } from "@/app/setups/realtime/socketio.setup";

const featureKeys = [...new Set(Object.values(featureEnvVars).flat())];
const previous = new Map(featureKeys.map((key) => [key, process.env[key]]));
let socketServer: ReturnType<typeof attachSocketIo> | undefined;

function clearFeatureKeys() { for (const key of featureKeys) delete process.env[key]; }

afterEach(async () => {
  for (const [key, value] of previous) value === undefined ? delete process.env[key] : process.env[key] = value;
  if (socketServer) await new Promise<void>((resolve) => socketServer!.close(() => resolve()));
  socketServer = undefined;
  vi.restoreAllMocks();
});

describe("optional vendor features", () => {
  it("returns a public, value-free health status without configuration", async () => {
    clearFeatureKeys();
    const response = await health();
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.status).toBe("ok");
    expect(body.mongodb).toBe("not_configured");
    expect(Object.values(body.features as Record<Feature, { configured: boolean }>).every((feature) => feature.configured === false)).toBe(true);
    expect(JSON.stringify(body)).not.toMatch(/AIza|sk_|pk_|mongodb\+srv:\/\//u);
  });

  it("fails closed for protected requests when Clerk is missing", async () => {
    clearFeatureKeys();
    await expect(requireUser()).rejects.toMatchObject({ code: "KEY_NOT_SET", status: 503, details: { feature: "clerk" } });
  });

  it("rejects Socket.IO handshakes with KEY_NOT_SET when Clerk is missing", async () => {
    clearFeatureKeys();
    socketServer = attachSocketIo(createServer());
    const middleware = (socketServer.of("/transcription") as unknown as { _fns: Array<(socket: unknown, next: (error?: Error & { data?: unknown }) => void) => void> })._fns[0]!;
    const error = await new Promise<(Error & { data?: unknown }) | undefined>((resolve) => middleware({ handshake: { auth: { token: "dummy" } } }, resolve));
    expect(error?.message).toContain("KEY_NOT_SET");
    expect(error?.data).toMatchObject({ code: "KEY_NOT_SET", feature: "clerk" });
  });
});
