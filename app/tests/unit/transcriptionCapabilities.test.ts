import { describe, expect, it } from "vitest";
import { BATCH_LANGUAGE_CODES, STREAMING_LANGUAGE_CODES } from "@/config/transcriptionCapabilities.config";

describe("AssemblyAI language capability catalog", () => {
  it("includes documented Bengali and Javanese codes for batch and all 32 realtime codes", () => {
    expect(BATCH_LANGUAGE_CODES).toContain("bn");
    expect(BATCH_LANGUAGE_CODES).toContain("jw");
    expect(BATCH_LANGUAGE_CODES).not.toContain("jv");
    expect(new Set(STREAMING_LANGUAGE_CODES).size).toBe(32);
    expect(STREAMING_LANGUAGE_CODES).toContain("hi");
  });

  it("includes the 99 batch languages and supported English regional variants", () => {
    const baseLanguages = BATCH_LANGUAGE_CODES.filter((code) => !code.startsWith("en_"));
    expect(baseLanguages).toHaveLength(99);
    expect(BATCH_LANGUAGE_CODES).toContain("en_au");
    expect(BATCH_LANGUAGE_CODES).toContain("en_uk");
    expect(BATCH_LANGUAGE_CODES).toContain("en_us");
  });
});
