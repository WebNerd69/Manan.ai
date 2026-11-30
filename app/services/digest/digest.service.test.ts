import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getDigestRecords: vi.fn(), getUserSettings: vi.fn() }));
vi.mock("@/repositories/digest.repository", () => ({ getDigestRecords: mocks.getDigestRecords }));
vi.mock("@/repositories/settings.repository", () => ({ getUserSettings: mocks.getUserSettings }));
import { getTodayDigest } from "./digest.service";

const now = new Date("2026-11-29T12:00:00.000Z");
const conversation = { _id:"111111111111111111111111", userId:"u1",title:"Lesson",category:"classroom",latestRunId:"r2",createdAt:now };
const output = (runId:string, attempt:number, cards:unknown[]) => ({ _id:`output${runId}${attempt}`,conversationId:conversation._id,runId,nodeId:"flashcardGenAgent",category:"classroom",attempt,createdAt:new Date("2026-11-29T10:00:00.000Z"),structured:{cards} });

describe("getTodayDigest", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.getUserSettings.mockResolvedValue({timezone:"UTC"}); });
  it("scopes repository access to the caller and uses only their latest conversation run", async () => {
    const retried=output("r2",2,[{question:"accepted",answer:"answer",topic:"Science"}]);
    const manager={_id:"manager",conversationId:conversation._id,runId:"r2",nodeId:"classroomManagerAgent",category:"classroom",attempt:2,createdAt:new Date("2026-11-29T10:00:00.000Z"),structured:{satisfactory:true}};
    mocks.getDigestRecords.mockResolvedValue({conversations:[conversation],outputs:[output("r1",3,[{question:"old",answer:"old"}]),output("r2",1,[{question:"redo",answer:"redo"}]),retried,manager],tasks:[]});
    const result=await getTodayDigest("u1",{range:"today",timezone:"UTC"},now);
    expect(mocks.getDigestRecords).toHaveBeenCalledWith("u1",expect.any(Date),expect.any(Date));
    expect(result.counts.cards).toBe(1); expect(result.decks[0].cards[0].question).toBe("accepted"); expect(result.decks[0].cards[0].id).toMatch(/^outputr22:0$/u);
  });
  it("includes open overdue tasks and marks date-only due dates correctly", async () => {
    const work={...conversation,category:"workMeeting",latestRunId:"r2"};
    mocks.getDigestRecords.mockResolvedValue({conversations:[work],outputs:[],tasks:[{taskId:"late",conversationId:work._id,runId:"r2",task:"Send notes",due:"2026-11-28",completed:false,createdAt:new Date("2026-11-20")},{taskId:"today",conversationId:work._id,runId:"r2",task:"Review",due:"2026-11-29",completed:false,createdAt:new Date("2026-11-20")}]});
    const result=await getTodayDigest("u1",{range:"today",timezone:"UTC"},now);
    expect(result.todoLists[0].tasks.map((task)=>[task.id,task.overdue])).toEqual([["late",true],["today",false]]);
  });
  it("returns the validated empty response when no records exist", async () => {
    mocks.getDigestRecords.mockResolvedValue({conversations:[],outputs:[],tasks:[]});
    const result=await getTodayDigest("u1",{range:"today",timezone:"invalid/time"},now);
    expect(result.timezone).toBe("UTC"); expect(result.counts).toEqual({cards:0,todoLists:0,lists:0,openTasks:0,openListItems:0,total:0});
  });
});
