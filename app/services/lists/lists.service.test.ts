import { beforeEach,describe,expect,it,vi } from "vitest";
const mocks=vi.hoisted(()=>({listCurrentListOutputs:vi.fn(),getListAggregate:vi.fn(),getListItem:vi.fn(),listItemsForOutput:vi.fn(),toLiveListItem:vi.fn((item:any)=>({id:item.id,outputId:item.outputId,checked:item.checked,version:item.version??0})),updateListItemChecked:vi.fn(),upsertGeneratedListItems:vi.fn()}));
vi.mock("@/repositories/outputs.repository",()=>({listCurrentListOutputs:mocks.listCurrentListOutputs}));
vi.mock("@/repositories/listItems.repository",()=>mocks);
import { listsService } from "./lists.service";
import { ConflictError,NotFoundError } from "@/types/lib/errors";

describe("listsService",()=>{
 beforeEach(()=>{vi.clearAllMocks();mocks.listCurrentListOutputs.mockResolvedValue([{output:{_id:"o1",conversationId:"c1",createdAt:new Date("2026-11-29"),structured:{items:[{text:"Milk",type:"buy"}]}},conversation:{title:"Errands"}}]);mocks.upsertGeneratedListItems.mockResolvedValue([{id:"i1",outputId:"o1",checked:false,version:0}]);mocks.getListAggregate.mockResolvedValue({outputId:"o1",checkedCount:0,openCount:1,buy:{checkedCount:0,openCount:1},sell:{checkedCount:0,openCount:0}});});
 it("lazily backfills old generated outputs idempotently on read",async()=>{const lists=await listsService.list("owner-a",{});expect(lists[0].items[0].id).toBe("i1");expect(mocks.upsertGeneratedListItems).toHaveBeenCalledWith(expect.objectContaining({userId:"owner-a",conversationId:"c1",outputId:"o1",refreshExisting:false}));});
 it("returns a neutral not-found and rejects stale versions for item updates",async()=>{mocks.getListItem.mockResolvedValueOnce(null);await expect(listsService.setChecked("other-user","i1",true)).rejects.toBeInstanceOf(NotFoundError);mocks.getListItem.mockResolvedValueOnce({id:"i1",outputId:"o1",checked:false,version:3});await expect(listsService.setChecked("owner-a","i1",true,2)).rejects.toBeInstanceOf(ConflictError);});
 it("keeps repeated desired state idempotent",async()=>{mocks.getListItem.mockResolvedValue({id:"i1",outputId:"o1",checked:true,version:2});await expect(listsService.setChecked("owner-a","i1",true,2)).resolves.toMatchObject({item:{id:"i1",checked:true,version:2}});expect(mocks.updateListItemChecked).not.toHaveBeenCalled();});
});
