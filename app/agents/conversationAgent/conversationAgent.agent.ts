import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { getModel } from "@/setups/llm/gemini.setup";
import { ConversationAgentInputSchema } from "./conversationAgent.schema";
import { conversationAgentPrompt } from "./conversationAgent.prompt";

export async function* streamConversationAnswer(input: unknown): AsyncGenerator<string> {
  const parsed = ConversationAgentInputSchema.parse(input);
  const modelStream = await getModel("smart").stream([
    new SystemMessage(`${conversationAgentPrompt}\n\nApp context:\n${JSON.stringify(parsed.context)}\n\nSession memory:\n${JSON.stringify(parsed.memory)}`),
    new HumanMessage(parsed.message),
  ]);
  for await (const chunk of modelStream) {
    if (typeof chunk.content === "string" && chunk.content.length > 0) yield chunk.content;
  }
}
