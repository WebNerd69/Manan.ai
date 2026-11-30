import { ConflictError, NotFoundError } from "@/types/lib/errors";
import { getTask, getTaskAggregate, listTasks, toLiveTask, updateTaskDone } from "@/repositories/tasks.repository";

export const tasksService={
  list:listTasks,
  async setDone(userId:string,taskId:string,done:boolean,version?:number){
    const current=await getTask(userId,taskId);
    if(!current)throw new NotFoundError("Task not found");
    const currentVersion=current.version??0;
    if(version!==undefined&&version!==currentVersion)throw new ConflictError();
    const same=(current.done??current.completed??false)===done;
    const updated=same?current:await updateTaskDone(userId,taskId,done,currentVersion);
    if(!updated){const latest=await getTask(userId,taskId);if(!latest)throw new NotFoundError("Task not found");if((latest.done??latest.completed??false)!==done)throw new ConflictError();return {task:toLiveTask(latest),aggregate:await getTaskAggregate(userId,current.conversationId)};}
    return {task:toLiveTask(updated),aggregate:await getTaskAggregate(userId,current.conversationId)};
  },
};
