// @vitest-environment jsdom
import { fireEvent,render,screen,waitFor } from "@testing-library/react";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { beforeEach,describe,expect,it,vi } from "vitest";
import { TradeList } from "./TradeList";
import { ListSlide } from "@src/components/today/slides/ListSlide";
import { useTodayDigest } from "@src/hooks/useTodayDigest";
import type { TodaySlide } from "@src/lib/digest";

const api=vi.hoisted(()=>vi.fn());
vi.mock("@src/lib/apiClient",()=>({apiRequest:api}));
vi.mock("sonner",()=>({toast:{success:vi.fn(),error:vi.fn(),info:vi.fn()}}));
const item={id:"i1",conversationId:"c1",outputId:"o1",itemKey:"k1",text:"Milk",type:"buy" as const,checked:false,version:0,updatedAt:"2026-11-29T00:00:00.000Z"};
const list={conversationId:"c1",outputId:"o1",title:"Errands",createdAt:"2026-11-29T09:00:00.000Z",items:[item],aggregate:{outputId:"o1",checkedCount:0,openCount:1,buy:{checkedCount:0,openCount:1},sell:{checkedCount:0,openCount:0}}};
const digest={range:"today",timezone:"UTC",generatedAt:"2026-11-29T10:00:00.000Z",decks:[],todoLists:[],lists:[{conversationId:"c1",outputId:"o1",title:"Errands",createdAt:"2026-11-29T09:00:00.000Z",items:[{id:"i1",text:"Milk",type:"buy" as const,checked:false,version:0}]}],counts:{cards:0,todoLists:0,lists:1,openTasks:0,openListItems:1,total:1}};
function LiveTodayList(){const query=useTodayDigest("today"),data=query.data?.lists[0];if(!data)return null;const slide={id:"list:o1",kind:"list" as const,title:data.title,category:"dayToDay",conversationId:data.conversationId,createdAt:data.createdAt,items:data.items};return <ListSlide slide={slide as Extract<TodaySlide,{kind:"list"}>}/>;}
describe("workspace and Today list checklist sync",()=>{
 beforeEach(()=>{api.mockReset();api.mockImplementation(async(path:string)=>{if(path.startsWith("/api/lists?"))return{lists:[list]};if(path.startsWith("/api/digest"))return digest;throw new Error("Unexpected request");});});
 it("updates both views optimistically and rolls both back after a failure",async()=>{
  const client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});const view=render(<QueryClientProvider client={client}><TradeList conversationId="c1" outputId="o1"/><LiveTodayList/></QueryClientProvider>);
  const boxes=await screen.findAllByRole("checkbox",{name:"Milk"});let fail!:()=>void;
  api.mockImplementation(async(path:string,_schema:unknown,init?:RequestInit)=>{if(path==="/api/list-items/i1"){if(init?.method==="PATCH")return new Promise((_resolve,reject)=>{fail=()=>reject(new Error("failed"));});return{item,aggregate:list.aggregate};}if(path.startsWith("/api/lists?"))return{lists:[list]};if(path.startsWith("/api/digest"))return digest;throw new Error("Unexpected request");});
  fireEvent.click(boxes[0]);await waitFor(()=>expect(screen.getAllByRole("checkbox",{name:"Milk"}).every((box)=>(box as HTMLInputElement).checked)).toBe(true));
  fail();await waitFor(()=>expect(screen.getAllByRole("checkbox",{name:"Milk"}).every((box)=>!(box as HTMLInputElement).checked)).toBe(true));
  view.unmount();client.clear();
 });
});
