"use client";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@src/lib/apiClient";
import { LiveTaskSchema } from "@src/types/checklists";

const TaskListSchema=z.object({tasks:z.array(LiveTaskSchema)}).strict();
export const taskQueryKey=(conversationId:string)=>["tasks",conversationId] as const;
export function useTasks(conversationId:string,enabled=true){return useQuery({queryKey:taskQueryKey(conversationId),enabled:enabled&&Boolean(conversationId),refetchOnWindowFocus:true,refetchOnReconnect:true,queryFn:async()=>(await apiRequest(`/api/tasks?conversationId=${encodeURIComponent(conversationId)}`,TaskListSchema)).tasks});}
