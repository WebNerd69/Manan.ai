import { afterEach, describe, expect, it } from "vitest";
import { parseEnv } from "@/app/config/env.config";
import { isConfigured } from "@/app/config/features.config";

describe("optional feature configuration", () => {
  const original = { GEMINI_API_KEY: process.env.GEMINI_API_KEY, ASSEMBLYAI_API_KEY: process.env.ASSEMBLYAI_API_KEY };
  afterEach(() => {
    if (original.GEMINI_API_KEY === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = original.GEMINI_API_KEY;
    if (original.ASSEMBLYAI_API_KEY === undefined) delete process.env.ASSEMBLYAI_API_KEY; else process.env.ASSEMBLYAI_API_KEY = original.ASSEMBLYAI_API_KEY;
  });
  it.each(["", "   ", "your_google_api_key_here", "changeme", "xxx", "<paste-key-here>"])('treats placeholder "%s" as unset', (value) => {
    process.env.GEMINI_API_KEY = value;
    expect(isConfigured("gemini")).toBe(false);
    expect(parseEnv({ GEMINI_API_KEY: value }).GEMINI_API_KEY).toBe("");
  });
  it("recognizes a real value without requiring it at import time", () => {
    process.env.ASSEMBLYAI_API_KEY = "valid-looking-test-value";
    expect(isConfigured("assemblyai")).toBe(true);
  });
});
