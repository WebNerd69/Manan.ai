"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiRequest } from "@src/lib/apiClient";
import { digestQueryKey } from "@src/hooks/useTodayDigest";
import { ClientDigestSchema } from "@src/types/digest";
import { z } from "zod";

const TaskResult = z.object({ task: z.object({ taskId: z.string() }).passthrough() }).passthrough();
export function useTaskToggle() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, completed }: { taskId: string; completed: boolean }) => apiRequest("/api/tasks", TaskResult, { method: "PATCH", body: JSON.stringify({ taskId, completed }) }),
    onMutate: async ({ taskId, completed }) => {
      const keys = client.getQueryCache().findAll({ queryKey: ["today-digest"] }).map((entry) => entry.queryKey);
      await Promise.all(keys.map((key) => client.cancelQueries({ queryKey: key })));
      const snapshots = keys.map((key) => [key, client.getQueryData(key)] as const);
      for (const [key, snapshot] of snapshots) {
        const parsed = ClientDigestSchema.safeParse(snapshot);
        if (parsed.success) client.setQueryData(key, { ...parsed.data, todoLists: parsed.data.todoLists.map((list) => ({ ...list, tasks: list.tasks.map((task) => task.id === taskId ? { ...task, done: completed, overdue: completed ? false : task.overdue } : task) })), counts: { ...parsed.data.counts, openTasks: parsed.data.counts.openTasks + (completed ? -1 : 1) } });
      }
      return { snapshots };
    },
    onError: (_error, _input, context) => { context?.snapshots.forEach(([key, data]) => client.setQueryData(key, data)); toast.error("Couldn’t update this task. Try again."); },
    onSuccess: () => { void client.invalidateQueries({ queryKey: ["today-digest"] }); },
  });
}
