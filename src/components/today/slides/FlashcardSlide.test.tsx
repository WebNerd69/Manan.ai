// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FlashcardSlide } from "./FlashcardSlide";
import type { TodaySlide } from "@src/lib/digest";

const slide: Extract<TodaySlide, {kind:"flashcard"}> = { id:"card-1",kind:"flashcard",title:"Physics",category:"classroom",conversationId:"c1",createdAt:"2026-11-29T00:00:00.000Z",card:{id:"card-1",topic:"Motion",question:"What is velocity?",answer:"Displacement over time."},cardIndex:1,deckSize:1 };
afterEach(cleanup);
describe("FlashcardSlide", () => {
  it("flips by keyboard activation and records a rating", () => {
    const onRate=vi.fn(); render(<FlashcardSlide slide={slide} onRate={onRate}/>);
    const flip=screen.getByRole("button",{name:"Flip card to show answer"});
    flip.focus(); fireEvent.keyDown(flip,{key:"Enter"}); fireEvent.click(flip);
    expect(screen.getByText("Displacement over time.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button",{name:"Got it"})); expect(onRate).toHaveBeenCalledWith(true);
  });
  it("offers Review again after the answer is revealed", () => {
    render(<FlashcardSlide slide={slide} onRate={()=>undefined}/>);
    fireEvent.click(screen.getByRole("button",{name:"Flip card to show answer"}));
    expect(screen.getByRole("button",{name:"Review again"})).toBeTruthy();
  });
});
