import { describe, expect, it } from "vitest";
import { getStructuredOutputKind } from "@src/lib/outputRegistry";

describe("structured output registry", () => {
  it("selects the classroom renderer and falls back safely for unknown nodes", () => {
    expect(getStructuredOutputKind("flashcardGenAgent")).toBe("flashcards");
    expect(getStructuredOutputKind("graphGenAgent")).toBe("graph");
    expect(getStructuredOutputKind("thingsToRememberAgent")).toBe("thingsToRemember");
    expect(getStructuredOutputKind("dayToDaySummaryGenAgent")).toBe("markdown");
    expect(getStructuredOutputKind("futureNode")).toBe("markdown");
  });
});
