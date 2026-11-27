import { AIMessage, HumanMessage, SystemMessage } from "@langchain/core/messages";
import { requireUser } from "@/lib/auth-user";
import connectDB, { Chat, Conversation } from "@/lib/db";
import { getModel } from "@/lib/llm";
import { searchAppContext } from "@/lib/langcache";
import { appendSession, readSession } from "@/lib/memory";
import { ChatSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const userId = await requireUser(); await connectDB();
    const parsed = ChatSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Invalid chat request", details: parsed.error.flatten() }, { status: 400 });
    const { conversationId, message } = parsed.data;
    const conversation = await Conversation.findOne({ _id: conversationId, userId }).lean() as { category?: string; language?: string } | null;
    if (!conversation) return Response.json({ error: "Conversation not found" }, { status: 404 });
    const [entries, history] = await Promise.all([searchAppContext({ userId, query: message }), readSession(userId, conversationId)]);
    const context = entries.map((entry, i) => `[Source ${i + 1}: ${entry.attributes?.category ?? "Conversation notes"} | conversation ${entry.attributes?.conversationId ?? "App context"}]\n${entry.response}`).join("\n\n");
    const messages = [new SystemMessage(`You are Manan AI's context-aware conversation agent. Answer from the user's App context and session. If App context does not mention a fact, say \"Not mentioned in your notes.\" Preserve exact names/numbers and use brief inline citations like [Source 1]. Current output language: ${conversation.language ?? "English"}. Do not provide medical diagnosis or change prescription instructions. Relevant App context:\n${context || "No matching App context was found."}`), ...history.map((item) => item.role === "user" ? new HumanMessage(item.content) : new AIMessage(item.content)), new HumanMessage(message)];
    const response = await getModel().invoke(messages);
    const answer = typeof response.content === "string" ? response.content : JSON.stringify(response.content);
    const citations = entries.map((entry) => ({ conversationId: entry.attributes?.conversationId, category: entry.attributes?.category }));
    await Promise.all([appendSession(userId, conversationId, { role: "user", content: message }, { role: "assistant", content: answer }), Chat.create({ userId, conversationId, role: "user", content: message }), Chat.create({ userId, conversationId, role: "assistant", content: answer, citations })]);
    return Response.json({ answer, citations });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Chat failed" }, { status: 503 }); }
}
