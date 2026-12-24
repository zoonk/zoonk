import { useEffect, useLayoutEffect, useRef } from "react";
import { LESSON_CONTENT_ID } from "../lesson/_utils/lesson-focus";
import { type GuidePlay } from "./use-guide";

const ROOM_OVER_BAR = 16;

/** The notebook's page scrolls itself. */
function lessonScroller() {
  return document.querySelector(`#${LESSON_CONTENT_ID}`) ?? document.scrollingElement;
}

/** Keeps what a press lit in sight over the bar, which grows taller with the verdict. */
function keepLitInView(scroller: Element) {
  const lit = scroller.querySelector(
    '[data-slot="guide-scene"] [data-state="now"]:not([data-later] *)',
  );

  const bar = scroller.querySelector('[data-slot="bottom-bar"]');

  if (!lit || !bar) {
    return;
  }

  const observer = new ResizeObserver(() => {
    const top = bar.getBoundingClientRect().top - ROOM_OVER_BAR;
    scroller.scrollTop += Math.max(lit.getBoundingClientRect().bottom - top, 0);
  });

  observer.observe(bar);
  return () => observer.disconnect();
}

/** A turn opens at its top, and what a press lit stays in sight. */
export function useSceneInView({ presses, turn }: GuidePlay) {
  const pressCount = presses.length;
  const shown = useRef("");

  useLayoutEffect(() => {
    if (shown.current !== turn.id) {
      shown.current = turn.id;
      lessonScroller()?.scrollTo({ top: 0 });
    }
  }, [turn.id]);

  useEffect(() => {
    const scroller = lessonScroller();
    return pressCount > 0 && scroller ? keepLitInView(scroller) : undefined;
  }, [pressCount]);
}
