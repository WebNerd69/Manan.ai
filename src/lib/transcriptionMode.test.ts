import { describe, expect, it } from "vitest";
import { countTranscriptWords, meetsTranscriptMinimum, selectTranscriptionMode } from "@src/lib/transcriptionMode";

describe("transcription capability selection and minimum transcript gate", () => {
  it("keeps Auto live, and selects batch mode when a selected language is not live-capable", () => {
    expect(selectTranscriptionMode([], ["en", "es"])).toBe("live");
    expect(selectTranscriptionMode(["hi", "en"], ["en", "es"])).toBe("batch");
    expect(selectTranscriptionMode(["en"], ["en", "es"])).toBe("live");
  });

  it("counts words and allows processing at the configured minimum only", () => {
    const exactlyThirty = Array.from({ length: 30 }, (_, index) => `word${index}`).join(" ");
    expect(countTranscriptWords("  one\n two   three ")).toBe(3);
    expect(meetsTranscriptMinimum(exactlyThirty, 30)).toBe(true);
    expect(meetsTranscriptMinimum("one two three", 30)).toBe(false);
  });
});
