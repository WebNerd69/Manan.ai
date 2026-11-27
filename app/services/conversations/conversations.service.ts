import { NotFoundError } from "@/types/lib/errors";
import { createConversation, getConversation, listConversations, updateTranscript } from "@/repositories/conversations.repository";
import { getOutputsForConversation } from "@/repositories/outputs.repository";

export const conversationService = {
  create: createConversation,
  list: listConversations,
  async detail(userId: string, id: string) {
    const conversation = await getConversation(userId, id);
    if (!conversation) throw new NotFoundError("Conversation not found");
    const outputs = await getOutputsForConversation(userId, id);
    return { conversation, outputs };
  },
  async correctTranscript(userId: string, id: string, text: string) {
    const conversation = await updateTranscript(userId, id, text);
    if (!conversation) throw new NotFoundError("Conversation not found");
    return conversation;
  },
};
