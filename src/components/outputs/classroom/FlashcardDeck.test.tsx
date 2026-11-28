// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FlashcardDeck } from "./FlashcardDeck";

describe("FlashcardDeck", () => {
  it("flips a card and tracks a session review tally", () => {
    render(<FlashcardDeck cards={[{ topic: "Ohm's law", question: "What is the relation?", answer: "V = I × R" }]} />);
    fireEvent.click(screen.getByRole("button", { name: "Show answer" }));
    expect(screen.getByText("V = I × R")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.getByText(/Got it 1 · Review again 0/u)).toBeTruthy();
  });
});
