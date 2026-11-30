import { NextResponse } from "next/server";
import { featureStatus } from "@/app/config/features.config";
import { getMongoDb, mongoHealthState } from "@/app/setups/db/mongodb.setup";
import { isConfigured } from "@/app/config/features.config";

export async function GET() {
  if (isConfigured("mongodb")) {
    try { await getMongoDb(); } catch { /* Health remains available while MongoDB is starting or unavailable. */ }
  }
  return NextResponse.json({ status: "ok", features: featureStatus(), mongodb: mongoHealthState() });
}
