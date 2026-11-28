import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { invokeModelWithFallback } from "@/setups/llm/gemini.setup";
import { ConversationAgentInputSchema } from "./conversationAgent.schema";
import { conversationAgentPrompt } from "./conversationAgent.prompt";

export async function* streamConversationAnswer(input: unknown): AsyncGenerator<string> {
  const parsed = ConversationAgentInputSchema.parse(input);
  const messages = [
    new SystemMessage(`${conversationAgentPrompt}\n\nApp context:\n${JSON.stringify(parsed.context)}\n\nSession memory:\n${JSON.stringify(parsed.memory)}`),
    new HumanMessage(parsed.message),
  ];
  const response = await invokeModelWithFallback("smart", (model) =>
    model.invoke(messages, { signal: AbortSignal.timeout(45_000) }),
  );
  const answer = messageText(response.content);
  if (!answer) throw new Error("The language model returned an empty answer.");
  for (const chunk of answer.match(/\S+\s*/gu) ?? []) yield chunk;
}

function messageText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.flatMap((part) => {
      if (typeof part === "string") return [part];
      if (part && typeof part === "object" && "text" in part && typeof part.text === "string") return [part.text];
      return [];
    }).join("");
  }
  return "";
}
