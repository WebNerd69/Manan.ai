"use client";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@src/lib/apiClient";
import { LiveListItemSchema,ListAggregateSchema } from "@src/types/checklists";

export const ListSchema=z.object({conversationId:z.string(),outputId:z.string(),title:z.string(),createdAt:z.string(),items:z.array(LiveListItemSchema),aggregate:ListAggregateSchema}).strict();
const ListsResponseSchema=z.object({lists:z.array(ListSchema)}).strict();
export const listQueryKey=(conversationId:string)=>["lists",conversationId] as const;
export function useLists(conversationId:string,enabled=true){return useQuery({queryKey:listQueryKey(conversationId),enabled:enabled&&Boolean(conversationId),refetchOnWindowFocus:true,refetchOnReconnect:true,queryFn:async()=>(await apiRequest(`/api/lists?conversationId=${encodeURIComponent(conversationId)}`,ListsResponseSchema)).lists});}
