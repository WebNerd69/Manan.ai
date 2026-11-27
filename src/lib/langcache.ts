const baseUrl = () => process.env.LANGCACHE_URL?.replace(/\/$/, "");
const cacheId = () => process.env.LANGCACHE_ID;
function config() {
  const url = baseUrl(), id = cacheId(), key = process.env.LANGCACHE_API_KEY;
  if (!url || !id || !key) throw new Error("Redis LangCache is not configured");
  return { url, id, key };
}

export async function addAppContext(input: { userId: string; conversationId: string; category: string; markdown: string }) {
  const { url, id, key } = config();
  const response = await fetch(`${url}/v1/caches/${id}/entries`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ prompt: `Conversation notes: ${input.category}. ${input.markdown.slice(0, 900)}`, response: input.markdown, attributes: { userId: input.userId, conversationId: input.conversationId, category: input.category } }) });
  if (!response.ok) throw new Error(`LangCache add failed (${response.status})`);
}

export async function searchAppContext(input: { userId: string; query: string; category?: string }) {
  const { url, id, key } = config();
  const response = await fetch(`${url}/v1/caches/${id}/entries/search`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ prompt: input.query.slice(0, 1024), attributes: { userId: input.userId }, similarityThreshold: 0.68, searchStrategies: ["semantic"] }) });
  if (!response.ok) throw new Error(`LangCache search failed (${response.status})`);
  const data = await response.json() as { entries?: Array<{ response?: string; attributes?: Record<string, string> }>; results?: Array<{ response?: string; attributes?: Record<string, string> }> };
  const entries = data.entries ?? data.results ?? [];
  return entries.filter((entry) => !input.category || !entry.attributes?.category || entry.attributes.category === input.category).filter((entry) => Boolean(entry.response));
}

export async function retrieveAppContext(input: { userId: string; query: string; category?: string }) {
  return (await searchAppContext(input)).map((entry) => entry.response).filter((text): text is string => Boolean(text)).join("\n\n---\n\n");
}
