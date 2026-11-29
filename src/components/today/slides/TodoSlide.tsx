"use client";
import Link from "next/link";
import { CheckSquare, ExternalLink } from "lucide-react";
import { Checkbox } from "@src/components/ui/checkbox";
import { useTaskToggle } from "@src/hooks/useTaskToggle";
import { categoryDotClass } from "@src/lib/digest";
import type { TodaySlide } from "@src/lib/digest";

export function TodoSlide({ slide }: { slide: Extract<TodaySlide, { kind: "todo" }> }) {
  const mutation = useTaskToggle();
  const done = slide.tasks.filter((task) => task.done).length;
  return <>
    <div className="flex items-center gap-2 text-xs text-muted-foreground"><CheckSquare className="size-4" />To-dos<span className="ml-auto">{done} of {slide.tasks.length} done</span></div>
    <h2 className="mt-4 text-lg font-semibold">{slide.title}</h2>
    <Link className="mt-1 inline-flex min-h-8 items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline" href={`/conversations/${encodeURIComponent(slide.conversationId)}`}><span aria-hidden="true" className={`size-2 rounded-full ${categoryDotClass(slide.category)}`} />Open conversation <ExternalLink className="size-3" /></Link>
    <div className="mt-4 space-y-1">{slide.tasks.map((task) => <label key={task.id} className="flex min-h-11 items-start gap-3 rounded-lg px-2 py-2 hover:bg-muted/50"><Checkbox checked={task.done} disabled={mutation.isPending} onChange={(event) => mutation.mutate({ taskId: task.id, completed: event.target.checked })} className="mt-0.5" /><span className={`min-w-0 flex-1 text-sm ${task.done ? "text-muted-foreground line-through" : ""}`}>{task.text}<span className="mt-1 flex flex-wrap gap-1.5">{task.owner && <small className="rounded-full border px-2 py-0.5 text-muted-foreground">{task.owner}</small>}{task.dueDate && <small className="rounded-full border px-2 py-0.5 text-muted-foreground">Due {task.dueDate}</small>}{task.overdue && <small className="rounded-full border border-amber-500/50 px-2 py-0.5 text-amber-700 dark:text-amber-300">Overdue</small>}</span></span></label>)}</div>
  </>;
}
