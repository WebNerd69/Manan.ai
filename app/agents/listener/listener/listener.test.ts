import { describe, expect, it } from "vitest";
import { listenerPrompt } from "./listener.prompt";

describe("listenerNode", () => {
  it("defines a focused agent instruction", () => {
    expect(listenerPrompt.length).toBeGreaterThan(10);
  });
});
