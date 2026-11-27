import Redis from "ioredis";

declare global { var __mananRedis: Redis | undefined }
export function getRedis() {
  if (!process.env.REDIS_URL) throw new Error("REDIS_URL is required for Redis Agent Memory");
  global.__mananRedis ??= new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 2, lazyConnect: true });
  return global.__mananRedis;
}
const keyFor = (userId: string, conversationId: string) => `manan:agent-memory:${userId}:${conversationId}`;
export async function readSession(userId: string, conversationId: string) {
  const redis = getRedis();
  if (redis.status === "wait") await redis.connect();
  return (await redis.lrange(keyFor(userId, conversationId), -18, -1)).map((item) => JSON.parse(item) as { role: "user" | "assistant"; content: string });
}
export async function appendSession(userId: string, conversationId: string, ...messages: Array<{ role: "user" | "assistant"; content: string }>) {
  const redis = getRedis();
  if (redis.status === "wait") await redis.connect();
  const key = keyFor(userId, conversationId);
  if (messages.length) await redis.rpush(key, ...messages.map((item) => JSON.stringify(item)));
  await redis.ltrim(key, -18, -1);
}
