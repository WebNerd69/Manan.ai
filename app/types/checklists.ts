import { z } from "zod";

export const LiveTaskSchema = z.object({ id:z.string(), taskId:z.string(), conversationId:z.string(), outputId:z.string().optional(), task:z.string(), owner:z.string().nullable().optional(), due:z.string().nullable().optional(), done:z.boolean(), completedAt:z.string().nullable().optional(), version:z.number().int().nonnegative(), updatedAt:z.string() }).passthrough();
export const LiveListItemSchema = z.object({ id:z.string(), userId:z.string().optional(), conversationId:z.string(), outputId:z.string(), itemKey:z.string(), text:z.string(), quantity:z.union([z.string(),z.number()]).optional(), type:z.enum(["buy","sell"]), checked:z.boolean(), checkedAt:z.string().nullable().optional(), version:z.number().int().nonnegative(), updatedAt:z.string() }).passthrough();
export const TaskAggregateSchema = z.object({ conversationId:z.string(), doneCount:z.number().int().nonnegative(), openCount:z.number().int().nonnegative() });
export const ListAggregateSchema = z.object({ outputId:z.string(), checkedCount:z.number().int().nonnegative(), openCount:z.number().int().nonnegative(), buy:z.object({checkedCount:z.number().int().nonnegative(),openCount:z.number().int().nonnegative()}), sell:z.object({checkedCount:z.number().int().nonnegative(),openCount:z.number().int().nonnegative()}) });
export const TaskPatchSchema = z.object({ done:z.boolean(), version:z.number().int().nonnegative().optional() }).strict();
export const ListItemPatchSchema = z.object({ checked:z.boolean(), version:z.number().int().nonnegative().optional() }).strict();
export type LiveTask = z.infer<typeof LiveTaskSchema>;
export type LiveListItem = z.infer<typeof LiveListItemSchema>;
