import { ObjectId } from "mongodb";
import { FlashcardDeckSchema } from "@/agents/classroom/flashcardGen/flashcardGen.schema";
import { DigestResponseSchema } from "@/app/types/digest";
import { getDigestRecords } from "@/repositories/digest.repository";
import { listItemsForOutput, upsertGeneratedListItems, type ListItemDocument } from "@/repositories/listItems.repository";
import { normalizeLegacyList } from "@/services/lists/lists.service";
import { getUserSettings } from "@/repositories/settings.repository";
import { getDigestWindow, isValidTimeZone, zonedDateTimeToUtc } from "./digest.time";

type Raw = Record<string, unknown>;
type DigestTask = { id: string; text: string; owner?: string; dueDate?: string; done: boolean; overdue: boolean };
const asRecord = (value: unknown): Raw => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Raw : {};
const date = (value: unknown, fallback = new Date(0)) => { const result = value instanceof Date ? value : new Date(String(value ?? "")); return Number.isNaN(result.getTime()) ? fallback : result; };
const id = (value: unknown) => value instanceof ObjectId ? value.toHexString() : String(value ?? "");
const skipped = (value: unknown) => asRecord(value).status === "skipped";
const iso = (value: unknown) => date(value).toISOString();
function conversationTitle(conversation: Raw): string {
  if (typeof conversation.title === "string" && conversation.title.trim()) return conversation.title.trim();
  const transcript = asRecord(conversation.transcript);
  if (typeof transcript.text === "string" && transcript.text.trim()) return transcript.text.trim().split(/\s+/u).slice(0, 9).join(" ");
  return "Conversation";
}

export async function getTodayDigest(userId: string, input: { range: "today" | "week"; timezone?: string }, now = new Date()) {
  const settings = await getUserSettings(userId);
  const timezone = isValidTimeZone(input.timezone) ? input.timezone : isValidTimeZone(settings.timezone) ? settings.timezone : "UTC";
  const { start, end } = getDigestWindow(input.range, timezone, now);
  const todayStart = getDigestWindow("today", timezone, now).start;
  const { conversations, outputs, tasks, listItems = [] } = await getDigestRecords(userId, start, end);
  const convById = new Map<string, Raw>(conversations.map((conversation: Raw) => [id(conversation._id), conversation]));
  const outputGroups = new Map<string, Raw[]>();
  for (const output of outputs as Raw[]) {
    const conversationId = String(output.conversationId ?? "");
    const conversation = convById.get(conversationId);
    if (!conversation || !conversation.latestRunId || output.runId !== conversation.latestRunId) continue;
    const key = `${conversationId}:${output.nodeId}`;
    outputGroups.set(key, [...(outputGroups.get(key) ?? []), output]);
  }
  const selected = new Map<string, Raw>();
  for (const [key, rows] of outputGroups) {
    rows.sort((a, b) => Number(b.attempt ?? 0) - Number(a.attempt ?? 0) || date(b.createdAt).getTime() - date(a.createdAt).getTime());
    const final = rows[0];
    const category = String(final.category ?? convById.get(String(final.conversationId))?.category ?? "");
    const managerId = category === "classroom" ? "classroomManagerAgent" : category === "workMeeting" ? "workMeetingManagerAgent" : category === "dayToDay" ? "dayToDayManagerAgent" : "";
    if (managerId) {
      const manager = (outputGroups.get(`${final.conversationId}:${managerId}`) ?? []).sort((a, b) => Number(b.attempt ?? 0) - Number(a.attempt ?? 0))[0];
      const verdict = manager ? asRecord(manager.structured) : undefined;
      const acceptedAttempt = Number(manager?.attempt ?? 0);
      if (manager && verdict?.satisfactory === false && manager.needsReview !== true) continue;
      if (acceptedAttempt && Number(final.attempt ?? 0) > acceptedAttempt) continue;
    }
    selected.set(key, final);
  }
  const decks: any[] = [], lists: any[] = [];
  for (const output of selected.values()) {
    const conversationId = String(output.conversationId), conversation = convById.get(conversationId)!;
    const createdAt = iso(output.updatedAt ?? output.createdAt), category = String(output.category ?? conversation.category ?? "");
    const title = conversationTitle(conversation);
    if (output.nodeId === "flashcardGenAgent") {
      if (skipped(output.structured)) continue;
      const flashcardData = FlashcardDeckSchema.safeParse(output.structured);
      const rawCards: unknown[] = flashcardData.success ? flashcardData.data.cards : [];
      const cards = rawCards.flatMap((rawCard, index: number) => { const card = asRecord(rawCard); return typeof card.question === "string" && typeof card.answer === "string" ? [{ id: String(card.id ?? `${id(output._id)}:${index}`), topic: String(card.topic ?? "General"), question: card.question, answer: card.answer }] : []; });
      if (cards.length) decks.push({ conversationId, title, category, createdAt, cards });
    }
    if (output.nodeId === "listMakerAgent") {
      if (skipped(output.structured)) continue;
      const outputId=id(output._id), generated=normalizeLegacyList(output.structured);
      const relevantRows=(listItems as Raw[]).filter((item)=>item.outputId===outputId) as unknown as ListItemDocument[];
      const persisted=relevantRows.length?relevantRows.map((item)=>({...item,checked:Boolean(item.checked),checkedAt:item.checkedAt instanceof Date?item.checkedAt.toISOString():item.checkedAt??null,updatedAt:iso(item.updatedAt)})):await upsertGeneratedListItems({userId,conversationId,outputId,items:generated,refreshExisting:false});
      const items=persisted.map((item)=>({id:item.id,text:item.text,...(item.quantity!==undefined?{quantity:item.quantity}:{}),type:item.type,checked:item.checked,checkedAt:item.checkedAt??null,version:item.version}));
      if (items.length) lists.push({ conversationId, outputId, title, createdAt, items });
    }
  }
  const taskGroups = new Map<string, { tasks: DigestTask[]; createdAt: Date }>();
  for (const task of tasks as Raw[]) {
    const conversationId = String(task.conversationId ?? ""), conversation = convById.get(conversationId);
    if (!conversation) continue;
    const due = task.due ? (typeof task.due === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(task.due) ? zonedDateTimeToUtc(Number(task.due.slice(0, 4)), Number(task.due.slice(5, 7)), Number(task.due.slice(8, 10)), timezone) : date(task.due, new Date(NaN))) : undefined;
    const completed = Boolean(task.done ?? task.completed);
    const taskCreatedAt = date(task.createdAt);
    const included = taskCreatedAt >= start && taskCreatedAt < end || Boolean(due && due >= start && due < end) || Boolean(!completed && due && due < start);
    if (!included) continue;
    const group = taskGroups.get(conversationId) ?? { tasks: [], createdAt: taskCreatedAt };
    if (taskCreatedAt > group.createdAt) group.createdAt = taskCreatedAt;
    group.tasks.push({ id: String(task.taskId), text: String(task.task ?? ""), ...(task.owner ? { owner: String(task.owner) } : {}), ...(task.due ? { dueDate: String(task.due) } : {}), done: completed, overdue: Boolean(!completed && due && due < todayStart) });
    taskGroups.set(conversationId, group);
  }
  const todoLists = [...taskGroups.entries()].map(([conversationId, group]) => {
    const conversation = convById.get(conversationId)!;
    return { conversationId, title: conversationTitle(conversation), category: String(conversation.category ?? "workMeeting"), createdAt: iso(group.createdAt), tasks: group.tasks };
  });
  decks.sort((a, b) => b.createdAt.localeCompare(a.createdAt)); lists.sort((a, b) => b.createdAt.localeCompare(a.createdAt)); todoLists.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const cards = decks.reduce((sum, deck) => sum + deck.cards.length, 0), openTasks = todoLists.reduce((sum, list) => sum + list.tasks.filter((task: DigestTask) => !task.done).length, 0),openListItems=lists.reduce((sum,list)=>sum+list.items.filter((item:{checked:boolean})=>!item.checked).length,0);
  return DigestResponseSchema.parse({ range: input.range, timezone, generatedAt: now.toISOString(), decks, todoLists, lists, counts: { cards, todoLists: todoLists.length, lists: lists.length, openTasks, openListItems, total: cards + todoLists.length + lists.length } });
}
