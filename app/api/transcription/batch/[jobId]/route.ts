import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/services/http/response.service";
import { requireUser } from "@/setups/auth/clerk.setup";
import { getBatchTranscription } from "@/services/transcription/assemblyaiBatch.service";

const JobIdSchema = z.string().uuid();

export async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
    try {
        const { jobId: rawJobId } = await context.params;
        const jobId = JobIdSchema.parse(rawJobId);
        return NextResponse.json(await getBatchTranscription(await requireUser(), jobId));
    } catch (error) {
        return jsonError(error);
    }
}
