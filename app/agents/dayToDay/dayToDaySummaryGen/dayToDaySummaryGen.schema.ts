import { z } from "zod";

export const DayToDaySummarySchema = z.object({
  whatHappened: z.string().trim().min(1),
  whatWasDecidedOrAdvised: z.string().trim().min(1),
  whatHappensNext: z.string().trim().min(1),
});
export type DayToDaySummary = z.infer<typeof DayToDaySummarySchema>;
