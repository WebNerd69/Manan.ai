import { requireUser } from "@/lib/auth-user";
import connectDB, { Conversation, Output, Task } from "@/lib/db";
import { RunSchema } from "@/lib/validation";
import { runTranscript } from "@/lib/graph";
import { z } from "zod";

const RequestSchema = RunSchema.extend({ confidence: z.number().min(0).max(1).optional() });
const encode = (data: unknown) => new TextEncoder().encode(`${JSON.stringify(data)}\n`);

export async function POST(request: Request) {
  let userId: string;
  try { userId = await requireUser(); await connectDB(); } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Sign in required" }, { status: 401 }); }
  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid transcript", details: parsed.error.flatten() }, { status: 400 });
  const body = parsed.data;
  if (body.transcript.split(/\s+/).filter(Boolean).length < 30) return Response.json({ error: "This transcript is under 30 words. Add more context or retry the recording." }, { status: 422 });
  if (!body.category && body.confidence !== undefined && body.confidence < 0.6) return Response.json({ error: "Choose a category before processing a low-confidence transcript." }, { status: 422 });
  let conversation;
  if (body.conversationId) conversation = await Conversation.findOne({ _id: body.conversationId, userId });
  if (!conversation) conversation = await Conversation.create({ userId, title: body.transcript.split(/[.!?\n]/)[0].slice(0, 80) || "Untitled conversation", category: body.category, language: body.language, transcript: body.transcript, status: "processing", threadId: crypto.randomUUID() });
  else await Conversation.updateOne({ _id: conversation._id, userId }, { $set: { transcript: body.transcript, category: body.category, language: body.language, status: "processing" } });

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (data: unknown) => { try { controller.enqueue(encode(data)); } catch {} };
      send({ type: "started", conversationId: String(conversation._id) });
      void runTranscript({ userId, conversationId: String(conversation._id), threadId: conversation.threadId, transcript: body.transcript, language: body.language, category: "", requestedCategory: body.category ?? "" }, (event) => send({ type: "progress", ...event }))
        .then(async (result) => {
          const markdown = result.outputs.final;
          if (!markdown) throw new Error("The workflow did not produce a final Markdown output");
          await Output.create({ userId, conversationId: conversation._id, category: result.category, markdown, data: result.outputs, agents: Object.keys(result.outputs), status: result.needsReview ? "needs_review" : "complete" });
          await Conversation.updateOne({ _id: conversation._id, userId }, { $set: { category: result.category, status: result.needsReview ? "needs_review" : "complete" } });
          for (const task of result.tasks) if (task.title) await Task.updateOne({ userId, conversationId: conversation._id, title: task.title }, { $setOnInsert: { userId, conversationId: conversation._id, title: task.title, dueAt: task.dueAt ? new Date(task.dueAt) : undefined, source: "workflow", status: "open" } }, { upsert: true });
          send({ type: "complete", conversationId: String(conversation._id), category: result.category, confidence: result.confidence, needsReview: result.needsReview, markdown, outputs: result.outputs, reminders: result.reminders, retries: result.retries });
          controller.close();
        })
        .catch(async (error: unknown) => {
          await Conversation.updateOne({ _id: conversation._id, userId }, { $set: { status: "error" } });
          send({ type: "error", message: error instanceof Error ? error.message : "Processing failed" });
          controller.close();
        });
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" } });
}
