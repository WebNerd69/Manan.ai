import { beforeEach,describe,expect,it,vi } from "vitest";

const repository=vi.hoisted(()=>({getTask:vi.fn(),getTaskAggregate:vi.fn(),listTasks:vi.fn(),toLiveTask:vi.fn((task:any)=>({id:task.taskId,taskId:task.taskId,conversationId:task.conversationId,task:task.task,done:task.done??task.completed??false,completedAt:null,version:task.version??0,updatedAt:"2026-11-29T00:00:00.000Z"})),updateTaskDone:vi.fn()}));
vi.mock("@/repositories/tasks.repository",()=>repository);
import { tasksService } from "./tasks.service";
import { ConflictError,NotFoundError } from "@/types/lib/errors";

describe("tasksService.setDone",()=>{
  beforeEach(()=>{vi.clearAllMocks();repository.getTask.mockResolvedValue({taskId:"t1",userId:"owner-a",conversationId:"c1",task:"Call",done:false,version:0,createdAt:new Date()});repository.updateTaskDone.mockResolvedValue({taskId:"t1",conversationId:"c1",task:"Call",done:true,version:1,createdAt:new Date()});repository.getTaskAggregate.mockResolvedValue({conversationId:"c1",doneCount:1,openCount:0});});
  it("scopes lookup to the caller and performs an explicit idempotent update",async()=>{await expect(tasksService.setDone("owner-a","t1",true)).resolves.toMatchObject({task:{id:"t1",done:true,version:1}});expect(repository.getTask).toHaveBeenCalledWith("owner-a","t1");expect(repository.updateTaskDone).toHaveBeenCalledWith("owner-a","t1",true,0);});
  it("does not write when the requested state is already current",async()=>{repository.getTask.mockResolvedValueOnce({taskId:"t1",conversationId:"c1",task:"Call",done:true,version:4,createdAt:new Date()});await expect(tasksService.setDone("owner-a","t1",true,4)).resolves.toMatchObject({task:{done:true,version:4}});expect(repository.updateTaskDone).not.toHaveBeenCalled();});
  it("rejects stale versions and hides foreign or missing tasks behind a 404",async()=>{await expect(tasksService.setDone("owner-a","t1",true,7)).rejects.toBeInstanceOf(ConflictError);repository.getTask.mockResolvedValueOnce(null);await expect(tasksService.setDone("other-user","t1",true)).rejects.toBeInstanceOf(NotFoundError);});
});
