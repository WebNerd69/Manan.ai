import { z } from "zod";

export const MedicineInformationSchema = z.object({
  nameAsHeard: z.string(),
  resolvedName: z.string().optional(),
  verified: z.boolean(),
  whatUsedFor: z.string().optional(),
  drugClass: z.string().optional(),
  doseAndTiming: z.string(),
  sources: z.array(z.object({ title: z.string(), url: z.string().url() })),
  flags: z.array(z.object({ type: z.enum(["verify", "research_unavailable", "low_confidence"]), text: z.string(), reason: z.string() })),
});

export const MedicineResearchSchema = z.object({
  medicines: z.array(MedicineInformationSchema),
  flags: z.array(z.object({ type: z.enum(["verify", "research_unavailable", "low_confidence"]), text: z.string(), reason: z.string() })),
});
export type MedicineInformation = z.infer<typeof MedicineInformationSchema>;
export type MedicineResearch = z.infer<typeof MedicineResearchSchema>;
