import { describe, expect, it } from "vitest";
import { signInUrlForRequest } from "@/setups/auth/redirectUrls";

describe("sign-in return URL", () => {
  it("preserves the local path and query while sending protected pages to sign-in", () => {
    const result = new URL(signInUrlForRequest("https://manan.example/record", "/record?mode=batch"));
    expect(result.pathname).toBe("/sign-in");
    expect(result.searchParams.get("redirect_url")).toBe("/record?mode=batch");
  });

  it("rejects protocol-relative return paths", () => {
    const result = new URL(signInUrlForRequest("https://manan.example/record", "//evil.example/path"));
    expect(result.origin).toBe("https://manan.example");
    expect(result.searchParams.get("redirect_url")).toBe("/dashboard");
  });
});
