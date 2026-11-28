"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Shuffle } from "lucide-react";
import { Button } from "@src/components/ui/button";
import { Card, CardContent } from "@src/components/ui/card";
import type { z } from "zod";
import { FlashcardDeckSchema } from "@src/types/structuredOutputs";

type Deck = z.infer<typeof FlashcardDeckSchema>;
export function FlashcardDeck({ cards }: Deck) {
  const [order, setOrder] = useState(() => cards.map((_, index) => index));
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [gotIt, setGotIt] = useState(0);
  const [review, setReview] = useState(0);
  const touchStartX = useRef<number | undefined>(undefined);
  const card = cards[order[index] ?? 0];

  if (!card) return <p className="text-sm text-muted-foreground">No flashcards were returned for this lecture.</p>;
  function move(delta: number) { setIndex((value) => (value + delta + order.length) % order.length); setFlipped(false); }
  function shuffle() { setOrder((prior) => [...prior].sort(() => Math.random() - 0.5)); setIndex(0); setFlipped(false); }

  return <section tabIndex={0} aria-label="Flashcards. Use left and right arrow keys to change cards." onKeyDown={(event) => { if (event.key === "ArrowRight") { event.preventDefault(); move(1); } else if (event.key === "ArrowLeft") { event.preventDefault(); move(-1); } else if ((event.key === "Enter" || event.key === " ") && event.target === event.currentTarget) { event.preventDefault(); setFlipped((value) => !value); } }} className="max-w-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground"><span>{card.topic}</span><span>Card {index + 1} of {cards.length}</span></div>
    <Card><CardContent className="p-0">
      <button type="button" onClick={() => setFlipped((value) => !value)} onTouchStart={(event) => { touchStartX.current = event.changedTouches[0]?.clientX; }} onTouchEnd={(event) => { const endX = event.changedTouches[0]?.clientX; if (touchStartX.current !== undefined && endX !== undefined && Math.abs(endX - touchStartX.current) > 50) move(endX < touchStartX.current ? 1 : -1); touchStartX.current = undefined; }} className="flex min-h-64 w-full flex-col items-center justify-center rounded-xl p-6 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={flipped ? "Show question" : "Show answer"}>
        <span className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">{flipped ? "Answer" : "Question"}</span>
        <span className="text-lg font-medium leading-relaxed">{flipped ? card.answer : card.question}</span>
        <span className="mt-5 text-xs text-muted-foreground">Select card to flip</span>
      </button>
    </CardContent></Card>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <div className="flex gap-2"><Button variant="outline" onClick={() => move(-1)} aria-label="Previous card"><ArrowLeft className="size-4"/>Previous</Button><Button variant="outline" onClick={() => move(1)} aria-label="Next card">Next<ArrowRight className="size-4"/></Button></div>
      <div className="flex gap-2"><Button variant="ghost" onClick={shuffle}><Shuffle className="size-4"/>Shuffle</Button><Button variant="outline" disabled={!flipped} onClick={() => setGotIt((value) => value + 1)}>Got it</Button><Button variant="outline" disabled={!flipped} onClick={() => setReview((value) => value + 1)}>Review again</Button></div>
    </div>
    <p className="mt-3 text-xs text-muted-foreground" aria-live="polite">Session tally · Got it {gotIt} · Review again {review}</p>
  </section>;
}
