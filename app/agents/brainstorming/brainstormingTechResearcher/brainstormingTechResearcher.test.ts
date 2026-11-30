import { describe, expect, it } from "vitest";
import { isDocumentationUrl, technologyWasMentioned } from "./brainstormingTechResearcher.agent";

describe("brainstormingTechResearcherAgent", () => {
  it("marks technologies mentioned only when their exact transcript quote is present", () => {
    const mentioned = [{ name: "Whisper", transcriptQuote: "Maybe we use Whisper." }];
    expect(technologyWasMentioned("Maybe we use Whisper. A mobile app is possible.", "Whisper API", mentioned)).toBe(true);
    expect(technologyWasMentioned("Maybe we use Whisper. A mobile app is possible.", "Whisper", [{ name: "Whisper", transcriptQuote: "maybe we use whisper" }])).toBe(true);
    expect(technologyWasMentioned("Maybe we use Whisper and a mobile app.", "React Native", mentioned)).toBe(false);
    expect(technologyWasMentioned("Use Whisper", "Whisper", mentioned)).toBe(false);
  });
  it("requires verified documentation-shaped URLs, not product blogs", () => {
    expect(isDocumentationUrl("https://docs.cloud.google.com/speech-to-text/docs")).toBe(true);
    expect(isDocumentationUrl("https://github.com/openai/whisper")).toBe(true);
    expect(isDocumentationUrl("https://www.assemblyai.com/blog/python-audio-processing-libraries")).toBe(false);
  });
});
