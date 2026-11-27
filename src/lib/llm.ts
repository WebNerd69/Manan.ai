import { ChatOpenAI } from "@langchain/openai";
export function getModel() {
  if (!process.env.LLM_API_KEY) throw new Error("LLM_API_KEY is required");
  return new ChatOpenAI({ apiKey: process.env.LLM_API_KEY, model: process.env.LLM_MODEL ?? "gpt-4.1-mini", temperature: 0.2, configuration: process.env.LLM_BASE_URL ? { baseURL: process.env.LLM_BASE_URL } : undefined });
}

export async function researchWeb(query: string) {
  const key = process.env.TAVILY_API_KEY;
  if (!key) throw new Error("TAVILY_API_KEY is required for research agents");
  const result = await fetch("https://api.tavily.com/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ api_key: key, query, search_depth: "advanced", max_results: 5, include_answer: true }) });
  if (!result.ok) throw new Error(`Tavily search failed (${result.status})`);
  return result.json();
}
