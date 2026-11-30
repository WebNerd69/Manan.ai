"use client";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@src/lib/apiClient";
import { ConversationListSchema, ConversationSchema, OutputSchema } from "@src/types/client";
export const queryKeys = { conversations: ["conversations"] as const, conversation: (id: string) => ["conversation", id] as const, outputs: (id: string) => ["outputs", id] as const, reminders: ["reminders"] as const };
const ConversationResponse = z.object({ conversation: z.unknown() }).passthrough();
const GroupedOutputsResponse = z.record(z.string(), z.array(OutputSchema));
export function flattenGroupedOutputs(data: unknown) { return Object.values(GroupedOutputsResponse.parse(data)).flat(); }
export function useConversations(enabled = true) { return useQuery({ queryKey: queryKeys.conversations, enabled, queryFn: async () => ConversationListSchema.parse(await apiRequest("/api/conversations", z.unknown())), refetchInterval: (query) => query.state.data?.some((conversation) => conversation.status === "running") ? 4_000 : false }); }
export function useConversation(id: string) { return useQuery({ queryKey: queryKeys.conversation(id), enabled: Boolean(id), queryFn: async () => ConversationSchema.parse((await apiRequest("/api/conversations/" + encodeURIComponent(id), ConversationResponse)).conversation) }); }
export function useOutputs(id: string) { return useQuery({ queryKey: queryKeys.outputs(id), enabled: Boolean(id), refetchOnWindowFocus:true,refetchOnReconnect:true,queryFn: async () => flattenGroupedOutputs(await apiRequest("/api/conversations/" + encodeURIComponent(id) + "/outputs", GroupedOutputsResponse)) }); }
