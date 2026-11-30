import { z, type ZodType } from "zod";

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string, public readonly runId?: string, public readonly feature?: string) {
    super(message);
    this.name = "ApiError";
  }
}

function returnToSignIn() {
  if (typeof window === "undefined" || window.location.pathname.startsWith("/sign-in")) return;
  const returnUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  try { window.sessionStorage.setItem("manan-session-expired", "1"); } catch { /* Continue to sign-in even when storage is unavailable. */ }
  window.location.assign(`/sign-in?redirect_url=${encodeURIComponent(returnUrl || "/dashboard")}`);
}

export async function apiRequest<T>(path: string, schema: ZodType<T>, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, { ...init, headers: { ...(init.body instanceof FormData ? {} : { "content-type": "application/json" }), ...init.headers }, cache: "no-store" });
  if (!response.ok) {
    const parsed = z.object({ error: z.object({ code: z.string().optional(), message: z.string().optional() }).passthrough().optional(), runId: z.string().optional() }).passthrough().safeParse(await response.json().catch(() => null));
    const errorCode = parsed.success ? parsed.data.error?.code ?? "REQUEST_FAILED" : "REQUEST_FAILED";
    const message = parsed.success ? parsed.data.error?.message ?? "" : "";
    if (errorCode === "KEY_NOT_SET" && typeof window !== "undefined") {
      const feature = parsed.success && typeof (parsed.data.error as Record<string, unknown>)?.feature === "string" ? String((parsed.data.error as Record<string, unknown>).feature) : undefined;
      window.dispatchEvent(new CustomEvent("manan:key-not-set", { detail: { feature, message } }));
    }
    const statusMessage = errorCode === "KEY_NOT_SET" ? "A required feature key is not set." : response.status === 401 ? "Sign in required." : response.status === 403 || response.status === 404 ? "Not found or you don't have access." : response.status === 409 ? "A run is already active." : "The request could not be completed.";
    if (response.status === 401) returnToSignIn();
    throw new ApiError(response.status, errorCode, message || statusMessage, parsed.success ? parsed.data.runId : undefined, parsed.success ? String((parsed.data.error as Record<string, unknown>)?.feature ?? "") || undefined : undefined);
  }
  const data: unknown = await response.json();
  return schema.parse(data);
}

export const EmptyObjectSchema = z.object({}).passthrough();
