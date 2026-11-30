import { z } from "zod";

export const ThingFlagSchema = z.object({
  type: z.enum(["verify", "research_unavailable", "low_confidence", "not_mentioned", "needs_review"]),
  text: z.string(),
  reason: z.string(),
});
const SafeSourceSchema = z.object({ title: z.string().min(1), url: z.string().url().refine((value) => ["http:", "https:"].includes(new URL(value).protocol)) });
export const RememberedMedicineSchema = z.object({
  nameAsHeard: z.string().min(1),
  resolvedName: z.string().optional(),
  verified: z.boolean(),
  timingFromConversation: z.string().optional(),
  commonSideEffects: z.array(z.string()),
  seriousSideEffects: z.array(z.string()),
  whatMayHappenAfterUse: z.array(z.string()),
  precautions: z.array(z.string()),
  whenToContactDoctor: z.array(z.string()),
  sources: z.array(SafeSourceSchema),
  flags: z.array(ThingFlagSchema),
});
export const ThingsToRememberSchema = z.object({
  variant: z.enum(["medical", "general"]),
  highlighted: z.boolean(),
  fromConversation: z.array(z.string()),
  medicines: z.array(RememberedMedicineSchema),
  notResearched: z.array(z.string()),
  generalNotes: z.array(z.string()),
  disclaimer: z.string().default("Confirm with your doctor or pharmacist."),
  flags: z.array(ThingFlagSchema),
});
export type ThingsToRemember = z.infer<typeof ThingsToRememberSchema>;
export type RememberedMedicine = z.infer<typeof RememberedMedicineSchema>;
