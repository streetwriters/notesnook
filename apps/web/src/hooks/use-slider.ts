/*
This file is part of the Notesnook project (https://notesnook.com/)

Copyright (C) 2023 Streetwriters (Private) Limited

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program.  If not, see <http://www.gnu.org/licenses/>.
*/

import { useCallback, useEffect, useRef } from "react";

type Slide = {
  index: number;
  node: HTMLElement;
  offset: number;
  width: number;
};

type SliderCallbacks = {
  onSliding?: (
    e: Event,
    options: {
      lastSlide: Slide | null;
      lastPosition: number;
      position: number;
      firstSlideWidth: number;
    }
  ) => void;
  onChange?: (
    e: Event,
    options: { position: number; slide: Slide; lastSlide: Slide | null }
  ) => void;
};

export default function useSlider(callbacks: SliderCallbacks = {}) {
  const ref = useRef<HTMLDivElement>(null);
  const slides = useRef<Slide[]>([]);
  const handlers = useRef(callbacks);
  handlers.current = callbacks;

  useEffect(() => {
    const slider = ref.current;
    if (!slider) return;
    let lastSlide: Slide | null = null;
    let lastPosition = slider.scrollLeft;
    let settleTimer = 0;

    function nearest(position: number) {
      return slides.current.reduce<Slide | undefined>(
        (best, slide) =>
          !best ||
          Math.abs(slide.offset - position) < Math.abs(best.offset - position)
            ? slide
            : best,
        undefined
      );
    }

    function finish() {
      const position = slider!.scrollLeft;
      const slide = nearest(position);
      if (!slide || lastSlide?.index === slide.index) return;
      const previous = lastSlide;
      lastSlide = slide;
      handlers.current.onChange?.(new Event("scroll"), {
        position,
        slide,
        lastSlide: previous
      });
    }

    function measure() {
      const nodes = Array.from(slider!.children).filter(
        (node): node is HTMLElement =>
          node instanceof HTMLElement &&
          !node.classList.contains("ms-track-box")
      );
      const measured = nodes.map((node, index) => ({
        index,
        node,
        offset: node.offsetLeft,
        width: node.getBoundingClientRect().width
      }));
      if (!measured.length || measured.some((slide) => !slide.width)) return;
      const previous = slides.current;
      const changed = measured.some(
        (slide, i) => slide.offset !== previous[i]?.offset
      );
      const activeIndex =
        lastSlide?.index ?? nearest(slider!.scrollLeft)?.index;
      slides.current = measured;
      if (lastSlide) lastSlide = measured[lastSlide.index] ?? null;
      if (previous.length && changed && activeIndex !== undefined) {
        const active = measured[activeIndex];
        if (active)
          slider!.scrollTo({ left: active.offset, behavior: "auto" });
      }
    }

    function onScroll(event: Event) {
      const position = slider!.scrollLeft;
      handlers.current.onSliding?.(event, {
        lastSlide,
        lastPosition,
        position,
        firstSlideWidth: slides.current[0]?.width || 1
      });
      const slide = nearest(position);
      if (slide && Math.abs(slide.offset - position) < 2) finish();
      lastPosition = position;
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(finish, 150);
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(slider);
    for (const slide of slides.current) observer.observe(slide.node);
    slider.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      slider.removeEventListener("scroll", onScroll);
      window.clearTimeout(settleTimer);
      slides.current = [];
    };
  }, []);

  const slideToIndex = useCallback((index: number) => {
    const slider = ref.current;
    const slide = slides.current[index];
    if (!slider || !slide) return;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    slider.scrollTo({
      left: slide.offset,
      behavior: reducedMotion ? "auto" : "smooth"
    });
  }, []);

  return { ref, slideToIndex };
}
