import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/app/setups/auth/clerk.setup";
import { searchAppContext } from "@/app/services/appContext/appContext.service";
import { jsonError } from "@/app/services/http/response.service";

const SearchSchema = z.object({
    query: z.string().min(1).max(2000),
    category: z.string().optional(),
    topK: z.number().int().min(1).max(20).default(5),
});
export async function POST(request: Request) {
    try {
        const userId = await requireUser();
        const input = SearchSchema.parse(await request.json());
        return NextResponse.json({
            results: await searchAppContext(
                userId,
                input.query,
                input.topK,
                input.category,
            ),
        });
    } catch (error) {
        return jsonError(error);
    }
}
