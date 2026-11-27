import { requireUser } from "@/lib/auth-user";
import { classifyTranscript } from "@/lib/graph";
import { z } from "zod";
const Schema = z.object({ transcript: z.string().trim().min(1).max(50000) });
export async function POST(request: Request) {
  try {
    await requireUser();
    const parsed = Schema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Invalid transcript" }, { status: 400 });
    return Response.json(await classifyTranscript(parsed.data.transcript));
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Classification failed" }, { status: 503 }); }
}
