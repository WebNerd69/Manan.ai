import { describe, expect, it } from "vitest";
import { nearestSlideIndex } from "./useSnapCarousel";

describe("nearestSlideIndex", () => {
  it("chooses the slide closest to the track center", () => {
    const track = { scrollLeft: 100, clientWidth: 300 } as HTMLElement;
    const slides = [
      { offsetLeft: 0, offsetWidth: 100 },
      { offsetLeft: 200, offsetWidth: 100 },
      { offsetLeft: 400, offsetWidth: 100 },
    ] as HTMLElement[];
    expect(nearestSlideIndex(track, slides)).toBe(1);
  });
  it("returns zero for an empty track", () => {
    expect(nearestSlideIndex({ scrollLeft: 0, clientWidth: 500 } as HTMLElement, [])).toBe(0);
  });
});
