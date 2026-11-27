import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ status: "ok", service: "manan-ai-backend", timestamp: new Date().toISOString() });
}
