import type { ClientDigest } from "@src/types/digest";

export type TodaySlide =
  | { id: string; kind: "todo"; title: string; category: string; conversationId: string; createdAt: string; tasks: ClientDigest["todoLists"][number]["tasks"] }
  | { id: string; kind: "list"; title: string; category: string; conversationId: string; createdAt: string; items: ClientDigest["lists"][number]["items"] }
  | { id: string; kind: "flashcard"; title: string; category: string; conversationId: string; createdAt: string; card: ClientDigest["decks"][number]["cards"][number]; cardIndex: number; deckSize: number };
export type SlideFilter = "all" | "todos" | "lists" | "flashcards";
export function categoryDotClass(category: string): string {
  if (category === "classroom") return "bg-sky-600";
  if (category === "workMeeting") return "bg-violet-600";
  if (category === "dayToDay") return "bg-emerald-600";
  return "bg-amber-600";
}

export function buildTodaySlides(digest: ClientDigest, filter: SlideFilter = "all"): TodaySlide[] {
  const slides: TodaySlide[] = [
    ...digest.todoLists.map((list) => ({ id: `todo:${list.conversationId}`, kind: "todo" as const, title: list.title, category: list.category, conversationId: list.conversationId, createdAt: list.createdAt, tasks: list.tasks })),
    ...digest.lists.map((list) => ({ id: `list:${list.outputId}`, kind: "list" as const, title: list.title, category: "dayToDay", conversationId: list.conversationId, createdAt: list.createdAt, items: list.items })),
    ...digest.decks.flatMap((deck) => deck.cards.map((card, index) => ({ id: `card:${card.id}`, kind: "flashcard" as const, title: deck.title, category: deck.category, conversationId: deck.conversationId, createdAt: deck.createdAt, card, cardIndex: index + 1, deckSize: deck.cards.length }))),
  ];
  if (filter === "todos") return slides.filter((slide) => slide.kind === "todo");
  if (filter === "lists") return slides.filter((slide) => slide.kind === "list");
  if (filter === "flashcards") return slides.filter((slide) => slide.kind === "flashcard");
  return slides;
}
