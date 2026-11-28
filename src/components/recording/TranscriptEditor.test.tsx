// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TranscriptEditor } from "./TranscriptEditor";

describe("TranscriptEditor confidence display", () => {
  it("highlights low confidence words inline while retaining the editable transcript", () => {
    render(<TranscriptEditor text="The voltage is 12 volts" language="en" segments={[
      { text: "The", startMs: 0, endMs: 120, confidence: 0.99 },
      { text: "voltage", startMs: 121, endMs: 350, confidence: 0.91 },
      { text: "is", startMs: 351, endMs: 420, confidence: 0.6 },
      { text: "12", startMs: 421, endMs: 520, confidence: 0.42 },
      { text: "volts", startMs: 521, endMs: 700, confidence: 0.99 },
    ]} onChange={() => undefined}/>);
    const highlighted = screen.getByLabelText("Transcript words with confidence highlighting").querySelector("mark");
    expect(highlighted?.textContent?.trim()).toBe("12");
    expect(highlighted?.getAttribute("title")).toContain("42%");
    expect(screen.getByRole("textbox", { name: "Transcript" })).toBeTruthy();
  });
});
