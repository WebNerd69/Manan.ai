import { NextResponse } from "next/server";
import { AppError } from "@/app/types/lib/errors";
import { ZodError } from "zod";

export function jsonError(error: unknown): NextResponse {
    if (error instanceof ZodError)
        return NextResponse.json(
            {
                error: {
                    code: "VALIDATION_ERROR",
                    message: error.issues.map((issue) => issue.message).join("; "),
                },
            },
            { status: 400 },
        );
    if (error instanceof AppError)
        return NextResponse.json(
            { error: { code: error.code, message: error.message, ...(error.details ?? {}) } },
            { status: error.status },
        );
    return NextResponse.json(
        { error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred" } },
        { status: 500 },
    );
}
