// @vitest-environment jsdom
import { fireEvent,render,screen,waitFor } from "@testing-library/react";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { beforeEach,describe,expect,it,vi } from "vitest";
import { TaskList } from "./TaskList";
import { TodoSlide } from "@src/components/today/slides/TodoSlide";
import { useTodayDigest } from "@src/hooks/useTodayDigest";
import type { TodaySlide } from "@src/lib/digest";

const api=vi.hoisted(()=>vi.fn());
vi.mock("@src/lib/apiClient",()=>({apiRequest:api}));
vi.mock("sonner",()=>({toast:{success:vi.fn(),error:vi.fn(),info:vi.fn()}}));
const task={id:"t1",taskId:"t1",conversationId:"c1",task:"Call",done:false,version:0,updatedAt:"2026-11-29T00:00:00.000Z"};
const digest={range:"today",timezone:"UTC",generatedAt:"2026-11-29T10:00:00.000Z",decks:[],todoLists:[{conversationId:"c1",title:"Meeting",category:"workMeeting",createdAt:"2026-11-29T09:00:00.000Z",tasks:[{id:"t1",text:"Call",done:false,overdue:false}]}],lists:[],counts:{cards:0,todoLists:1,lists:0,openTasks:1,openListItems:0,total:1}};
function LiveTodayTodo(){const query=useTodayDigest("today");const slide={id:"todo:c1",kind:"todo" as const,title:"Meeting",category:"workMeeting",conversationId:"c1",createdAt:"2026-11-29T09:00:00.000Z",tasks:query.data?.todoLists[0]?.tasks??[]};return <TodoSlide slide={slide as Extract<TodaySlide,{kind:"todo"}>}/>;}
function renderBoth(){const client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});const view=render(<QueryClientProvider client={client}><TaskList conversationId="c1"/><LiveTodayTodo/></QueryClientProvider>);return{client,...view};}
describe("workspace and Today task checklist sync",()=>{
 beforeEach(()=>{api.mockReset();api.mockImplementation(async(path:string)=>{if(path.startsWith("/api/tasks?"))return{tasks:[task]};if(path.startsWith("/api/digest"))return digest;throw new Error("Unexpected request");});});
 it("updates both views optimistically and rolls both back on a failed PATCH",async()=>{
  const {client,unmount}=renderBoth();const boxes=await screen.findAllByRole("checkbox",{name:"Call"});let fail!:()=>void;
  api.mockImplementation(async(path:string,_schema:unknown,init?:RequestInit)=>{if(path==="/api/tasks/t1"){if(init?.method==="PATCH")return new Promise((_resolve,reject)=>{fail=()=>reject(new Error("failed"));});return{task,aggregate:{conversationId:"c1",doneCount:0,openCount:1}};}if(path.startsWith("/api/tasks?"))return{tasks:[task]};if(path.startsWith("/api/digest"))return digest;throw new Error("Unexpected request");});
  fireEvent.click(boxes[0]);
  await waitFor(()=>expect(screen.getAllByRole("checkbox",{name:"Call"}).every((box)=>(box as HTMLInputElement).checked)).toBe(true));
  fail();
  await waitFor(()=>expect(screen.getAllByRole("checkbox",{name:"Call"}).every((box)=>!(box as HTMLInputElement).checked)).toBe(true));
  unmount();client.clear();
 });
});
