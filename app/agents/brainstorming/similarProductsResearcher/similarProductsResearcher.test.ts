import { describe, expect, it } from "vitest";
import { SimilarProductsStructuredSchema } from "./similarProductsResearcher.schema";
import { mentionsProduct, renderSimilarProductsMarkdown } from "./similarProductsResearcher.agent";

describe("similarProductsResearcherAgent", () => {
  it("keeps sourced product evidence, comparison, gaps, and limited-result status in markdown", () => {
    const url = "https://product.example/about";
    const value = SimilarProductsStructuredSchema.parse({
      ideaProfile: { coreIdea: "voice transcription", targetUsers: ["students"], domain: "education", category: "transcription tools", keyFeatures: ["live"], constraints: [], searchKeywords: [] },
      products: [{ name: "VoiceNote", url, overview: { text: "Live transcription", sourceUrls: [url] }, targetUsers: [], keyFeatures: [], pricing: { text: "Free tier", sourceUrls: [url], asOf: "2026" }, pros: [{ text: "Live notes", sourceUrls: [url], marketingOnly: true }], cons: [], confidence: "low", sources: [{ title: "Official page", url, kind: "vendor" }] }],
      comparison: { features: ["Live"], products: [{ name: "VoiceNote", values: { Live: "Yes" }, sourceUrls: [url] }] },
      marketGaps: [{ text: "No classroom mode described", sourceUrls: [url] }],
      researchTrace: { queries: [{ q: "transcription products 2026", resultCount: 1, ms: 5 }], urlsExtracted: [url], urlsVerified: [url], droppedClaims: 0 }, flags: ["limited_results"],
    });
    const markdown = renderSimilarProductsMarkdown(value);
    expect(markdown).toContain("Comparison table");
    expect(markdown).toContain("Market gaps");
    expect(markdown).toContain("Vendor claim");
    expect(markdown).toContain("Limited results");
    expect(() => SimilarProductsStructuredSchema.parse({ ...value, products: [{ ...value.products[0], url: "javascript:alert(1)" }] })).toThrow();
  });
  it("matches product mentions across title and excerpt formatting", () => {
    expect(mentionsProduct("Wave AI: a note taker and recorder", "Wave AI")).toBe(true);
    expect(mentionsProduct("Goodnotes brings notes and transcription together", "Goodnotes")).toBe(true);
    expect(mentionsProduct("Best lecture apps for students", "Wave AI")).toBe(false);
  });
});
