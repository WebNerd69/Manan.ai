import { getMongoDb } from "@/setups/db/mongodb.setup";
import type { LiveTask } from "@/app/types/checklists";

export type WorkTask = {
  taskId: string; userId: string; conversationId: string; runId: string; outputId?: string; task: string;
  owner?: string | null; due?: string | null; done?: boolean; completed?: boolean; completedAt?: Date | null;
  version?: number; createdAt: Date; updatedAt?: Date;
};

export function toLiveTask(task: WorkTask): LiveTask {
  const updatedAt = task.updatedAt ?? task.createdAt;
  return { id: task.taskId, taskId: task.taskId, conversationId: task.conversationId, ...(task.outputId ? { outputId: task.outputId } : {}), task: task.task, ...(task.owner !== undefined ? { owner: task.owner } : {}), ...(task.due !== undefined ? { due: task.due } : {}), done: task.done ?? task.completed ?? false, completedAt: task.completedAt?.toISOString() ?? null, version: task.version ?? 0, updatedAt: updatedAt.toISOString() };
}

export async function listTasks(userId: string, conversationId?: string): Promise<LiveTask[]> {
  const db = await getMongoDb();
  const rows = await db.collection<WorkTask>("tasks").find({ userId, ...(conversationId ? { conversationId } : {}) }).sort({ createdAt: -1 }).toArray();
  return rows.map(toLiveTask);
}

export async function getTask(userId: string, taskId: string): Promise<WorkTask | null> {
  const db = await getMongoDb();
  return db.collection<WorkTask>("tasks").findOne({ userId, taskId });
}

export async function upsertGeneratedTasks(input: { userId: string; conversationId: string; runId: string; outputId: string; tasks: Array<{ taskId?: string; task: string; owner?: string; due?: string }> }) {
  const db = await getMongoDb();
  const now = new Date();
  const ids: string[] = [];
  for (const task of input.tasks) {
    const normalized = task.task.trim().toLocaleLowerCase().replace(/\s+/gu, " ");
    if (!normalized) continue;
    const taskId = task.taskId ?? `${input.conversationId}:${normalized.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/gu, "")}`;
    ids.push(taskId);
    await db.collection<WorkTask>("tasks").updateOne(
      { userId: input.userId, taskId },
      { $set: { conversationId: input.conversationId, runId: input.runId, outputId: input.outputId, task: task.task.trim(), owner: task.owner ?? null, due: task.due ?? null, updatedAt: now }, $setOnInsert: { userId: input.userId, taskId, done: false, completedAt: null, version: 0, createdAt: now } },
      { upsert: true },
    );
  }
  await db.collection<WorkTask>("tasks").deleteMany({ userId: input.userId, conversationId: input.conversationId, taskId: { $nin: ids } });
}

export async function updateTaskDone(userId: string, taskId: string, done: boolean, expectedVersion?: number): Promise<WorkTask | null> {
  const db = await getMongoDb();
  const current = await getTask(userId, taskId);
  if (!current) return null;
  const currentVersion = current.version ?? 0;
  if (expectedVersion !== undefined && expectedVersion !== currentVersion) return null;
  if ((current.done ?? current.completed ?? false) === done) return current;
  const now = new Date();
  const versionCondition = current.version === undefined ? { version: { $exists: false } } : { version: currentVersion };
  const result = await db.collection<WorkTask>("tasks").findOneAndUpdate(
    { userId, taskId, ...versionCondition },
    { $set: { done, completedAt: done ? now : null, updatedAt: now }, $unset: { completed: "" }, $inc: { version: 1 } },
    { returnDocument: "after" },
  );
  return result ?? null;
}

export async function getTaskAggregate(userId: string, conversationId: string) {
  const tasks = await listTasks(userId, conversationId);
  const doneCount = tasks.filter((task) => task.done).length;
  return { conversationId, doneCount, openCount: tasks.length - doneCount };
}
