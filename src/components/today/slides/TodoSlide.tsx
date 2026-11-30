"use client";
import Link from "next/link";
import { CheckSquare,ExternalLink } from "lucide-react";
import { Checkbox } from "@src/components/ui/checkbox";
import { useToggleTask } from "@src/hooks/useToggleChecklistItem";
import { selectTodoProgress } from "@src/lib/checklistCache";
import type { TodaySlide } from "@src/lib/digest";

type Todo=Extract<TodaySlide,{kind:"todo"}>["tasks"][number];
function TodoItem({task}:{task:Todo}){
  const mutation=useToggleTask(task.id);
  return <label className={`flex min-h-11 items-start gap-3 rounded-lg px-2 py-2 hover:bg-muted/50 ${mutation.isPending?"opacity-70":""}`}><Checkbox checked={task.done} aria-checked={task.done} aria-label={task.text} onChange={(event)=>mutation.mutate(event.currentTarget.checked)} className="mt-0.5"/><span className={`min-w-0 flex-1 text-sm ${task.done?"text-muted-foreground line-through":""}`}>{task.text}<span className="mt-1 flex flex-wrap gap-1.5">{task.owner&&<small className="rounded-full border px-2 py-0.5 text-muted-foreground">{task.owner}</small>}{task.dueDate&&<small className="rounded-full border px-2 py-0.5 text-muted-foreground">Due {task.dueDate}</small>}{task.overdue&&<small className="rounded-full border border-amber-500/50 px-2 py-0.5 text-amber-700 dark:text-amber-300">Overdue</small>}</span></span></label>;
}
export function TodoSlide({slide}:{slide:Extract<TodaySlide,{kind:"todo"}>}){
  const progress=selectTodoProgress(slide.tasks);
  return <><div className="flex items-center gap-2 text-xs text-muted-foreground"><CheckSquare className="size-4"/>To-dos<span className="ml-auto">{progress.doneCount} of {progress.total} done</span></div><h2 className="mt-4 text-lg font-semibold">{slide.title}</h2><Link className="mt-1 inline-flex min-h-8 items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline" href={`/conversations/${encodeURIComponent(slide.conversationId)}`}><span aria-hidden="true" className="size-2 rounded-full bg-violet-600"/>Open conversation <ExternalLink className="size-3"/></Link><div className="mt-4 space-y-1">{slide.tasks.map((task)=><TodoItem key={task.id} task={task}/>)}</div>{progress.total>0&&progress.openCount===0&&<p className="mt-3 text-sm text-muted-foreground">All done</p>}</>;
}