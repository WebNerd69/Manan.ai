import { describe,expect,it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { applyChecklistPatch,restoreChecklistCaches,selectListProgress,selectTodoProgress,snapshotChecklistCaches } from "./checklistCache";

describe("shared checklist cache",()=>{
  it("patches task query, output and every digest range, then derives counts, overdue and markdown",()=>{
    const client=new QueryClient();
    const task={id:"t1",taskId:"t1",task:"Call",done:false,version:0,updatedAt:"2026-11-29T00:00:00Z",due:"2020-01-01"};
    client.setQueryData(["tasks","c1"],[task]);
    client.setQueryData(["outputs","c1"],[{nodeId:"toDoListGenAgent",structured:{tasks:[{id:"t1",task:"Call",done:false}]},markdown:"- [ ] Call"}]);
    const digest={range:"today",timezone:"UTC",generatedAt:"2026-11-29T10:00:00.000Z",todoLists:[{tasks:[{id:"t1",text:"Call",done:false,overdue:true}]}],lists:[],counts:{openTasks:1,openListItems:0}};
    client.setQueryData(["today-digest","today","UTC"],digest);
    client.setQueryData(["today-digest","week","UTC"],digest);
    applyChecklistPatch(client,"task","t1",{id:"t1",taskId:"t1",done:true,version:1,updatedAt:"2026-11-29T10:01:00Z"});
    expect(client.getQueryData<any[]>(["tasks","c1"])?.[0].done).toBe(true);
    expect(client.getQueryData<any[]>(["outputs","c1"])?.[0].markdown).toContain("- [x] Call");
    for(const range of ["today","week"]){const value=client.getQueryData<any>(["today-digest",range,"UTC"]);expect(value.counts.openTasks).toBe(0);expect(value.todoLists[0].tasks[0].overdue).toBe(false);}
  });
  it("patches list item caches and recalculates per-type progress and digest counts",()=>{
    const client=new QueryClient(),items:Array<{id:string;text:string;type:"buy"|"sell";checked:boolean}>=[{id:"i1",text:"Milk",type:"buy",checked:false},{id:"i2",text:"Old bike",type:"sell",checked:false}];
    client.setQueryData(["lists","c1"],[{outputId:"o1",items,aggregate:{outputId:"o1"}}]);
    client.setQueryData(["today-digest","today","UTC"],{lists:[{items}],todoLists:[],counts:{openTasks:0,openListItems:2}});
    applyChecklistPatch(client,"listItem","i1",{id:"i1",checked:true,version:1,updatedAt:"2026-11-29T10:01:00Z"});
    const list=client.getQueryData<any[]>(["lists","c1"])![0];
    expect(list.items[0].checked).toBe(true);expect(list.aggregate.buy).toEqual({checkedCount:1,openCount:0,total:1});expect(list.aggregate.sell.openCount).toBe(1);
    expect(client.getQueryData<any>(["today-digest","today","UTC"])?.counts.openListItems).toBe(1);
    expect(selectListProgress(items).buy.openCount).toBe(1);expect(selectTodoProgress([{done:true},{done:false}])).toMatchObject({doneCount:1,openCount:1,total:2});
  });
  it("restores all related cached query snapshots",()=>{
    const client=new QueryClient(),key=["tasks","c1"] as const;client.setQueryData(key,[{id:"t1",done:false}]);
    const snapshot=snapshotChecklistCaches(client);applyChecklistPatch(client,"task","t1",{id:"t1",done:true});restoreChecklistCaches(client,snapshot);
    expect(client.getQueryData<any[]>(key)?.[0].done).toBe(false);
  });
});
