// @vitest-environment jsdom
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SetupBanner } from "./SetupBanner";
import type { Feature } from "@/app/config/features.config";

const emptyFlags = Object.fromEntries(["gemini", "clerk", "mongodb", "redisIrisMemory", "redisIrisLangCache", "assemblyai", "tavily", "googleCalendar"].map((key) => [key, { configured: false, envVars: [] }])) as unknown as Record<Feature, { configured: boolean; envVars: readonly string[] }>;

describe("SetupBanner", () => {
  it("lists missing setup keys and can be dismissed", () => {
    render(<SetupBanner features={emptyFlags} />);
    expect(screen.getByTestId("setup-banner").textContent).toContain("Google API key not set.");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss setup status" }));
    expect(screen.queryByTestId("setup-banner")).toBeNull();
  });
});
