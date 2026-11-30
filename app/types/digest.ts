import { z } from "zod";

export const DigestRangeSchema = z.enum(["today", "week"]);
export const DigestQuerySchema = z.object({ range: DigestRangeSchema.default("today"), tz: z.string().optional() });
export const DigestCardSchema = z.object({ id: z.string(), topic: z.string(), question: z.string(), answer: z.string() });
export const DigestTaskSchema = z.object({ id: z.string(), text: z.string(), owner: z.string().optional(), dueDate: z.string().optional(), done: z.boolean(), overdue: z.boolean() });
export const DigestListItemSchema = z.object({ id: z.string(), text: z.string(), quantity: z.union([z.string(), z.number()]).optional(), type: z.enum(["buy", "sell"]), checked: z.boolean(), checkedAt: z.string().nullable().optional(), version: z.number().int().nonnegative() });
export const DigestDeckSchema = z.object({ conversationId: z.string(), title: z.string(), category: z.string(), createdAt: z.string(), cards: z.array(DigestCardSchema) });
export const DigestTodoListSchema = z.object({ conversationId: z.string(), title: z.string(), category: z.string(), createdAt: z.string(), tasks: z.array(DigestTaskSchema) });
export const DigestListSchema = z.object({ conversationId: z.string(), outputId: z.string(), title: z.string(), createdAt: z.string(), items: z.array(DigestListItemSchema) });
export const DigestResponseSchema = z.object({ range: DigestRangeSchema, timezone: z.string(), generatedAt: z.string(), decks: z.array(DigestDeckSchema), todoLists: z.array(DigestTodoListSchema), lists: z.array(DigestListSchema), counts: z.object({ cards: z.number().int().nonnegative(), todoLists: z.number().int().nonnegative(), lists: z.number().int().nonnegative(), openTasks: z.number().int().nonnegative(), openListItems:z.number().int().nonnegative(), total: z.number().int().nonnegative() }) });
export type DigestResponse = z.infer<typeof DigestResponseSchema>;
