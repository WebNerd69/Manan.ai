import { z } from "zod";
import { getEnv } from "@/app/config/env.config";
import { withExponentialBackoff } from "@/types/lib/retry";

const TavilyResultSchema = z.object({
    title: z.string(),
    url: z.string().url(),
    content: z.string().optional().default(""),
});
const TavilyResponseSchema = z.object({ results: z.array(TavilyResultSchema) });
export type TavilyResult = z.infer<typeof TavilyResultSchema>;

export async function searchTavily(
    query: string,
    includeDomains: string[] = [],
): Promise<TavilyResult[]> {
    const apiKey = getEnv().TAVILY_API_KEY;
    if (!apiKey) throw new Error("Missing required environment variable TAVILY_API_KEY");
    return withExponentialBackoff(
        async () => {
            const response = await fetch("https://api.tavily.com/search", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                    api_key: apiKey,
                    query,
                    include_domains: includeDomains,
                    search_depth: "basic",
                }),
            });
            if (!response.ok)
                throw new Error(`Tavily request failed (${response.status})`);
            return TavilyResponseSchema.parse(await response.json()).results;
        },
        { attempts: 3 },
    );
}
