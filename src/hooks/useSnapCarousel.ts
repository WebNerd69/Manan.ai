"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export function nearestSlideIndex(track: HTMLElement, slides: readonly HTMLElement[]): number {
  if (!slides.length) return 0;
  const center = track.scrollLeft + track.clientWidth / 2;
  let nearest = 0, distance = Number.POSITIVE_INFINITY;
  slides.forEach((slide, index) => { const current = Math.abs(slide.offsetLeft + slide.offsetWidth / 2 - center); if (current < distance) { nearest = index; distance = current; } });
  return nearest;
}

export function useSnapCarousel(ids: string[]) {
  const trackRef = useRef<HTMLDivElement>(null), slideRefs = useRef<(HTMLElement | null)[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const raf = useRef<number | undefined>(undefined);
  const goTo = useCallback((index: number, behavior?: ScrollBehavior) => {
    const track = trackRef.current, slide = slideRefs.current[index];
    if (!track || !slide) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({ left: slide.offsetLeft - (track.clientWidth - slide.clientWidth) / 2, behavior: reduce ? "auto" : behavior ?? "smooth" });
  }, []);
  useEffect(() => { setActiveIndex((current) => Math.min(current, Math.max(ids.length - 1, 0))); }, [ids.length]);
  useEffect(() => {
    const track = trackRef.current; if (!track) return;
    const update = () => { if (raf.current) cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => setActiveIndex(nearestSlideIndex(track, slideRefs.current.filter((slide): slide is HTMLElement => Boolean(slide))))); };
    let timeout: ReturnType<typeof setTimeout>;
    const fallback = () => { clearTimeout(timeout); timeout = setTimeout(update, 100); };
    track.addEventListener("scroll", update, { passive: true }); track.addEventListener("scrollend", update); track.addEventListener("scroll", fallback, { passive: true });
    const resize = new ResizeObserver(() => goTo(activeIndex, "auto")); resize.observe(track);
    return () => { track.removeEventListener("scroll", update); track.removeEventListener("scrollend", update); track.removeEventListener("scroll", fallback); resize.disconnect(); clearTimeout(timeout); if (raf.current) cancelAnimationFrame(raf.current); };
  }, [activeIndex, goTo, ids.length]);
  return { trackRef, slideRefs, activeIndex, setActiveIndex, goTo };
}
