"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@src/lib/apiClient";

export const TaskSchema = z.object({ taskId: z.string(), conversationId: z.string(), task: z.string(), owner: z.string().nullable().optional(), due: z.string().nullable().optional(), completed: z.boolean().default(false) }).passthrough();
const TaskListSchema = z.object({ tasks: z.array(TaskSchema) }).passthrough();
const TaskResponseSchema = z.object({ task: TaskSchema }).passthrough();
export const taskQueryKey = (conversationId: string) => ["tasks", conversationId] as const;

export function useTasks(conversationId: string, enabled = true) {
  return useQuery({ queryKey: taskQueryKey(conversationId), enabled: enabled && Boolean(conversationId), queryFn: async () => (await apiRequest(`/api/tasks?conversationId=${encodeURIComponent(conversationId)}`, TaskListSchema)).tasks });
}

export function useUpdateTask(conversationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (update: { taskId: string; completed?: boolean; task?: string; owner?: string | null; due?: string | null }) => (await apiRequest("/api/tasks", TaskResponseSchema, { method: "PATCH", body: JSON.stringify(update) })).task,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: taskQueryKey(conversationId) }),
  });
}
