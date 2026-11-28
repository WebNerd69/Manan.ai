import { conversationId, type Conversation } from "@src/types/client";

export function resolveChatConversationScope(requestedId: string | null, conversations: Conversation[]): string {
  if (!requestedId) return "";
  return conversations.some((conversation) => conversationId(conversation) === requestedId) ? requestedId : "";
}
