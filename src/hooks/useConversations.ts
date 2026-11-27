"use client";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@src/lib/apiClient";
import { ConversationListSchema, ConversationSchema, OutputListSchema } from "@src/types/client";
export const queryKeys = { conversations: ["conversations"] as const, conversation: (id: string) => ["conversation", id] as const, outputs: (id: string) => ["outputs", id] as const, reminders: ["reminders"] as const };
const ConversationResponse = z.object({ conversation: z.unknown() }).passthrough();
const OutputsResponse = z.object({ outputs: OutputListSchema }).passthrough();
export function useConversations() { return useQuery({ queryKey: queryKeys.conversations, queryFn: async () => ConversationListSchema.parse(await apiRequest("/api/conversations", z.unknown())) }); }
export function useConversation(id: string) { return useQuery({ queryKey: queryKeys.conversation(id), enabled: Boolean(id), queryFn: async () => ConversationSchema.parse((await apiRequest("/api/conversations/" + encodeURIComponent(id), ConversationResponse)).conversation) }); }
export function useOutputs(id: string) { return useQuery({ queryKey: queryKeys.outputs(id), enabled: Boolean(id), queryFn: async () => (await apiRequest("/api/conversations/" + encodeURIComponent(id) + "/outputs", OutputsResponse)).outputs }); }
