import { describe, expect, it } from "vitest";
import { ThingsToRememberSchema } from "./thingsToRemember.schema";
import { buildResearchedMedicine, filterSourcedClaims, isLowConfidenceMedicine, limitMedicines, researchedMedicine, variantForSubCategory } from "./thingsToRemember.agent";
import { dayToDayManagerPrompt } from "../dayToDayManager/dayToDayManager.prompt";

describe("thingsToRememberAgent", () => {
  it("selects the medical or general variant by subcategory", () => {
    expect(variantForSubCategory("doctorsAppointment")).toBe("medical");
    expect(variantForSubCategory("medicalShop")).toBe("medical");
    expect(variantForSubCategory("economic")).toBe("general");
  });
  it("requires the structured safety fields and defaults the disclaimer", () => {
    const result = ThingsToRememberSchema.parse({ variant: "medical", highlighted: true, fromConversation: [], medicines: [], notResearched: [], generalNotes: [], flags: [] });
    expect(result.disclaimer).toBe("Confirm with your doctor or pharmacist.");
  });
  it("does not allow claims from non-retrieved or non-allowlisted URLs", () => {
    const claims = [{ text: "May cause nausea", sourceUrl: "https://www.nhs.uk/medicine" }, { text: "May cause dizziness", sourceUrl: "https://untrusted.example/drug" }];
    expect(filterSourcedClaims(claims, new Set([claims[0].sourceUrl, claims[1].sourceUrl]), ["nhs.uk"]).map((claim) => claim.text)).toEqual(["May cause nausea"]);
    expect(filterSourcedClaims(claims, new Set([claims[1].sourceUrl]), ["nhs.uk"])).toEqual([]);
  });
  it("emits no safety claims or sources when research cannot resolve a name", () => {
    const result = buildResearchedMedicine({ nameAsHeard: "Brand Q", sourceQuote: "Brand Q" }, {
      resolved: false, confidence: "low", resolvedName: "Possible drug", commonSideEffects: [{ text: "May cause nausea", sourceUrl: "https://www.nhs.uk/medicines/example" }], seriousSideEffects: [], whatMayHappenAfterUse: [], precautions: [], whenToContactDoctor: [],
    }, [{ title: "NHS", url: "https://www.nhs.uk/medicines/example", content: "source text" }], ["nhs.uk"]);
    expect(result.verified).toBe(false);
    expect(result.commonSideEffects).toEqual([]);
    expect(result.sources).toEqual([]);
  });
  it("caps medicine research and detects low-confidence transcript spans", () => {
    expect(limitMedicines(["A", "B", "C"], 2)).toEqual({ research: ["A", "B"], remainder: ["C"] });
    const state = { transcript: { text: "I take metforman", segments: [{ text: "metforman", startMs: 0, endMs: 100, confidence: 0.3 }], quality: { wordCount: 2, lowConfidenceSpans: [], detectedLanguages: [], noiseSuspected: false } } } as never;
    expect(isLowConfidenceMedicine({ nameAsHeard: "metforman", sourceQuote: "I take metforman" }, state)).toBe(true);
  });
  it("does not research a low-confidence medicine or emit side-effect claims", async () => {
    const state = { transcript: { text: "I take metfor-man", segments: [{ text: "metfor-man", startMs: 0, endMs: 100, confidence: 0.2 }], quality: { wordCount: 2, lowConfidenceSpans: [], detectedLanguages: [], noiseSuspected: true } } } as never;
    const result = await researchedMedicine({ nameAsHeard: "metfor-man", sourceQuote: "I take metfor-man" }, state, ["nhs.uk"]);
    expect(result.medicine.verified).toBe(false);
    expect(result.medicine.commonSideEffects).toEqual([]);
    expect(result.medicine.seriousSideEffects).toEqual([]);
  });
  it("sets explicit manager safety requirements", () => {
    expect(dayToDayManagerPrompt).toContain("every safety claim must be traceable");
    expect(dayToDayManagerPrompt).toContain("no output may tell the user to start, stop");
  });
});
