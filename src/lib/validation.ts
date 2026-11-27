import { z } from "zod";

export const CategorySchema = z.enum(["Classroom", "Work Meeting", "Brainstorming", "Day-to-Day"]);
export const RunSchema = z.object({ transcript: z.string().trim().min(1).max(50000), category: CategorySchema.optional(), language: z.string().min(2).max(40).default("English"), conversationId: z.string().optional() });
export const ChatSchema = z.object({ conversationId: z.string().min(1), message: z.string().trim().min(1).max(8000) });
export const EditTranscriptSchema = z.object({ transcript: z.string().trim().min(1).max(50000) });
