// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useToggleTask } from "./useToggleChecklistItem";
import type { ClientDigest } from "@src/types/digest";

const apiMock = vi.hoisted(() => vi.fn());
vi.mock("@src/lib/apiClient", () => ({ apiRequest: apiMock }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
afterEach(() => vi.clearAllMocks());

describe("useTaskToggle optimistic updates", () => {
  it("restores the prior digest after a task update fails", async () => {
    apiMock.mockRejectedValue(new Error("offline"));
    const client = new QueryClient({ defaultOptions:{queries:{retry:false},mutations:{retry:false}} });
    const key=["today-digest","today","UTC"] as const;
    const digest: ClientDigest={range:"today",timezone:"UTC",generatedAt:"2026-11-29T00:00:00Z",decks:[],lists:[],todoLists:[{conversationId:"c1",title:"Meeting",category:"workMeeting",createdAt:"2026-11-29T00:00:00Z",tasks:[{id:"t1",text:"Call",done:false,overdue:false}]}],counts:{cards:0,todoLists:1,lists:0,openTasks:1,openListItems:0,total:1}};
    client.setQueryData(key,digest);
    const wrapper=({children}:{children:React.ReactNode})=><QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const {result}=renderHook(()=>useToggleTask("t1"),{wrapper});
    await act(async()=>{ await expect(result.current.mutateAsync(true)).rejects.toThrow("offline"); });
    expect(client.getQueryData<ClientDigest>(key)?.todoLists[0].tasks[0].done).toBe(false);
    client.clear();
  });
});
