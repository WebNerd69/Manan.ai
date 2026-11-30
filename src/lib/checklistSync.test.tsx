// @vitest-environment jsdom
import { act,renderHook } from "@testing-library/react";
import { QueryClient } from "@tanstack/react-query";
import { afterEach,describe,expect,it,vi } from "vitest";
import { broadcastChecklistUpdate,useChecklistSync } from "./checklistSync";

class MockBroadcastChannel {
  static instances:MockBroadcastChannel[]=[];
  onmessage:((event:MessageEvent)=>void)|null=null;
  closed=false;
  constructor(readonly name:string){MockBroadcastChannel.instances.push(this);}
  postMessage(data:unknown){for(const channel of MockBroadcastChannel.instances)if(channel!==this&&channel.name===this.name)channel.onmessage?.({data} as MessageEvent);}
  close(){this.closed=true;}
}
describe("checklist cross-tab sync",()=>{
  afterEach(()=>{MockBroadcastChannel.instances=[];vi.unstubAllGlobals();});
  it("applies another tab's item and closes its listener on unmount",()=>{
    vi.stubGlobal("BroadcastChannel",MockBroadcastChannel);
    const client=new QueryClient(),item={id:"item-1",checked:false,version:0,updatedAt:"2026-11-29T00:00:00Z"};
    client.setQueryData(["lists","c1"],[{items:[item]}]);
    const {unmount}=renderHook(()=>useChecklistSync(client));
    const listener=MockBroadcastChannel.instances[0];
    act(()=>broadcastChecklistUpdate("listItem",{...item,checked:true,version:1,updatedAt:"2026-11-29T00:01:00Z"}));
    expect(client.getQueryData<any[]>(["lists","c1"])?.[0].items[0].checked).toBe(false);
    act(()=>{const remote=new MockBroadcastChannel("manan-checklists");remote.postMessage({type:"checklist-item-updated",kind:"listItem",item:{...item,checked:true,version:1,updatedAt:"2026-11-29T00:01:00Z"},senderId:"remote-tab"});});
    expect(client.getQueryData<any[]>(["lists","c1"])?.[0].items[0].checked).toBe(true);
    unmount();expect(listener.closed).toBe(true);client.clear();
  });
});
