"use client";
import { Card,CardContent } from "@src/components/ui/card";
import { Checkbox } from "@src/components/ui/checkbox";
import { useTasks } from "@src/hooks/useTasks";
import { useToggleTask } from "@src/hooks/useToggleChecklistItem";
import { selectTodoProgress } from "@src/lib/checklistCache";
import type { LiveTask } from "@src/types/checklists";

function TaskRow({task}:{task:LiveTask}){
  const mutation=useToggleTask(task.id);
  return <li className={`flex items-start gap-3 border-b pb-3 last:border-0 last:pb-0 ${mutation.isPending?"opacity-70":""}`}>
    <label className="flex min-h-11 min-w-0 flex-1 items-start gap-3">
      <Checkbox checked={task.done} aria-checked={task.done} aria-label={task.task} onChange={(event)=>mutation.mutate(event.currentTarget.checked)} className="mt-1 size-5"/>
      <span className="min-w-0"><span className={task.done?"block text-sm text-muted-foreground line-through":"block text-sm font-medium"}>{task.task}</span><span className="mt-1 block text-xs text-muted-foreground">{[task.owner,task.due?`Due ${task.due}`:undefined].filter(Boolean).join(" · ")||"Owner and date not specified"}</span></span>
    </label>
  </li>;
}
export function TaskList({conversationId}:{conversationId:string}){
  const tasks=useTasks(conversationId);
  if(tasks.isPending)return <Card><CardContent className="p-5"><div className="h-20 animate-pulse rounded bg-muted"/></CardContent></Card>;
  if(tasks.isError)return <Card><CardContent className="p-5"><p role="alert" className="text-sm text-destructive">Couldn’t load meeting tasks.</p></CardContent></Card>;
  const progress=selectTodoProgress(tasks.data);
  return <Card><CardContent className="p-5"><div className="mb-4"><h2 className="font-semibold">Meeting tasks</h2><p className="mt-1 text-xs text-muted-foreground">{progress.doneCount} of {progress.total} done · {progress.openCount} open</p></div>
    {progress.total===0?<p className="text-sm text-muted-foreground">No tasks were identified in this meeting.</p>:<><ul className="space-y-3">{tasks.data.map((task)=><TaskRow key={task.id} task={task}/>)}</ul>{progress.openCount===0&&<p className="mt-3 text-sm text-muted-foreground">All done</p>}</>}
  </CardContent></Card>;
}
