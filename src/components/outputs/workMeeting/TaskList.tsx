"use client";

import { useUpdateTask, useTasks } from "@src/hooks/useTasks";
import { Card, CardContent } from "@src/components/ui/card";

export function TaskList({ conversationId }: { conversationId: string }) {
  const tasks = useTasks(conversationId);
  const update = useUpdateTask(conversationId);
  if (tasks.isPending) return <Card><CardContent className="p-5"><div className="h-20 animate-pulse rounded bg-muted" /></CardContent></Card>;
  if (tasks.isError) return <Card><CardContent className="p-5"><p role="alert" className="text-sm text-destructive">Couldn’t load meeting tasks.</p></CardContent></Card>;
  return <Card><CardContent className="p-5">
    <h2 className="mb-4 font-semibold">Meeting tasks</h2>
    {tasks.data.length === 0 ? <p className="text-sm text-muted-foreground">No tasks were identified in this meeting.</p> : <ul className="space-y-3">{tasks.data.map((task) => <li key={task.taskId} className="flex items-start gap-3 border-b pb-3 last:border-0 last:pb-0">
      <input type="checkbox" checked={task.completed} disabled={update.isPending} onChange={(event) => update.mutate({ taskId: task.taskId, completed: event.currentTarget.checked })} className="mt-1 size-5 accent-primary" aria-label={`Mark ${task.task} ${task.completed ? "incomplete" : "complete"}`} />
      <div className="min-w-0"><p className={task.completed ? "text-sm text-muted-foreground line-through" : "text-sm font-medium"}>{task.task}</p><p className="mt-1 text-xs text-muted-foreground">{[task.owner, task.due ? `Due ${task.due}` : undefined].filter(Boolean).join(" · ") || "Owner and date not specified"}</p></div>
    </li>)}</ul>}
    {update.isError && <p role="alert" className="mt-3 text-sm text-destructive">Could not update the task. Try again.</p>}
  </CardContent></Card>;
}
