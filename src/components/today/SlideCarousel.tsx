"use client";
import { useEffect, useMemo, useRef, useState, type PointerEvent, type KeyboardEvent } from "react";
import { Button } from "@src/components/ui/button";
import { nearestSlideIndex, useSnapCarousel } from "@src/hooks/useSnapCarousel";
import type { TodaySlide } from "@src/lib/digest";
import { TodoSlide } from "./slides/TodoSlide";
import { ListSlide } from "./slides/ListSlide";
import { FlashcardSlide } from "./slides/FlashcardSlide";

export function SlideCarousel({ slides, allItemIds }: { slides: TodaySlide[]; allItemIds: string[] }) {
  const ids = useMemo(() => slides.map((slide) => slide.id), [slides]), { trackRef, slideRefs, activeIndex, goTo } = useSnapCarousel(ids);
  const [ratings, setRatings] = useState({ known: 0, review: 0 });
  const drag = useRef<{x:number;left:number;time:number;lastX:number}|null>(null);
  useEffect(() => { try { const saved = sessionStorage.getItem("manan-today-slide"); const index = saved ? ids.indexOf(saved) : -1; if (index >= 0) goTo(index, "auto"); } catch { /* Session restoration is optional. */ } }, []);
  useEffect(() => { try { if (ids[activeIndex]) sessionStorage.setItem("manan-today-slide", ids[activeIndex]); } catch { /* Session restoration is optional. */ } }, [activeIndex, ids]);
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("input,a,label,button:not(.flashcard-flip),[role=checkbox]")) return;
    if (event.key === "ArrowRight") { event.preventDefault(); goTo(Math.min(activeIndex + 1, slides.length - 1)); }
    if (event.key === "ArrowLeft") { event.preventDefault(); goTo(Math.max(activeIndex - 1, 0)); }
    if (event.key === "Home") { event.preventDefault(); goTo(0); }
    if (event.key === "End") { event.preventDefault(); goTo(slides.length - 1); }
  };
  const pointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || (event.target as HTMLElement).closest("button,input,a,label")) return;
    drag.current = { x: event.clientX, left: event.currentTarget.scrollLeft, time: performance.now(), lastX: event.clientX };
    event.currentTarget.dataset.dragging = "true"; event.currentTarget.style.scrollSnapType = "none"; event.currentTarget.setPointerCapture(event.pointerId);
  };
  const pointerMove = (event: PointerEvent<HTMLDivElement>) => { if (!drag.current) return; event.currentTarget.scrollLeft = drag.current.left + drag.current.x - event.clientX; drag.current.lastX = event.clientX; };
  const pointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const elapsed = Math.max(1, performance.now() - drag.current.time), velocity = (drag.current.x - event.clientX) / elapsed;
    event.currentTarget.style.scrollSnapType = "x mandatory"; delete event.currentTarget.dataset.dragging;
    const nearest = nearestSlideIndex(event.currentTarget, slideRefs.current.filter((slide): slide is HTMLElement => Boolean(slide)));
    const target = Math.max(0, Math.min(slides.length - 1, nearest + (Math.abs(velocity) > 0.45 ? Math.sign(velocity) : 0)));
    drag.current = null; goTo(target);
  };
  return <div className="flex min-h-0 flex-1 flex-col justify-center" onKeyDown={keyDown}>
    <div className="today-track" ref={trackRef} tabIndex={0} role="region" aria-roledescription="carousel" aria-label="Today's generated cards" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp}>
      <div className="today-track-spacer" aria-hidden="true"/>
      {slides.map((slide,index) => <article key={slide.id} ref={(node) => { slideRefs.current[index] = node; }} role="group" aria-roledescription="slide" aria-label={`${index+1} of ${slides.length}`} aria-current={index===activeIndex ? "true" : undefined} className={`today-slide ${index===activeIndex ? "is-active" : ""}`}>
        {Math.abs(index-activeIndex) > 2 ? <div className="h-full" aria-hidden="true"/> : <div className="today-card-content">
          {slide.kind === "todo" ? <TodoSlide slide={slide}/> : slide.kind === "list" ? <ListSlide slide={slide} allItemIds={allItemIds}/> : <FlashcardSlide slide={slide} onRate={(known) => { setRatings((value) => ({ ...value, [known ? "known" : "review"]: value[known ? "known" : "review"] + 1 })); goTo(Math.min(index+1,slides.length-1)); }}/ >}
        </div>}
      </article>)}
      <div className="today-track-spacer" aria-hidden="true"/>
    </div>
    <p className="sr-only" aria-live="polite" aria-atomic="true">{slides.length ? `Slide ${activeIndex + 1} of ${slides.length}` : "No slides"}</p>
    <div className="mt-4 flex items-center justify-center gap-3">
      <span className="min-w-14 text-center text-xs tabular-nums text-muted-foreground">{slides.length ? `${activeIndex+1} / ${slides.length}` : "0 / 0"}</span>
      {slides.length <= 12 && <div className="flex max-w-[45vw] items-center gap-1.5 overflow-hidden">{slides.map((slide,index)=><button key={slide.id} aria-label={`Go to slide ${index+1}`} aria-current={index===activeIndex ? "true" : undefined} onClick={()=>goTo(index)} className={`size-2 rounded-full ${index===activeIndex ? "bg-foreground" : "bg-muted-foreground/35"}`}/>)}</div>}
      <span className="hidden text-xs text-muted-foreground sm:inline">{ratings.known ? `Got it ${ratings.known} · Review ${ratings.review}` : ""}</span>
      <div className="hidden gap-2 md:flex"><Button variant="outline" size="sm" disabled={activeIndex===0} onClick={()=>goTo(activeIndex-1)}>Previous</Button><Button variant="outline" size="sm" disabled={activeIndex>=slides.length-1} onClick={()=>goTo(activeIndex+1)}>Next</Button></div>
    </div>
  </div>;
}
