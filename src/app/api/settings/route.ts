import { requireUser } from "@/lib/auth-user";
import connectDB, { User } from "@/lib/db";
export async function GET() {
  try {
    const userId = await requireUser(); await connectDB();
    const user = await User.findOne({ clerkId: userId }).lean() as { googleTokens?: unknown } | null;
    return Response.json({ calendarConnected: Boolean(user?.googleTokens), integrations: { mongodb: Boolean(process.env.MONGODB_URI), redis: Boolean(process.env.REDIS_URL), llm: Boolean(process.env.LLM_API_KEY), wispr: Boolean(process.env.WISPR_WS_URL && process.env.WISPR_API_KEY), langcache: Boolean(process.env.LANGCACHE_URL && process.env.LANGCACHE_API_KEY && process.env.LANGCACHE_ID), tavily: Boolean(process.env.TAVILY_API_KEY), calendar: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) } });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Unable to load integration status" }, { status: 503 }); }
}
