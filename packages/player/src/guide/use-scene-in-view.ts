import { useEffect, useLayoutEffect, useRef } from "react";
import { LESSON_CONTENT_ID } from "../lesson/_utils/lesson-focus";
import { type GuidePlay } from "./use-guide";

const ROOM_OVER_BAR = 16;

/** The notebook's page scrolls itself. */
function lessonScroller() {
  return document.querySelector(`#${LESSON_CONTENT_ID}`) ?? document.scrollingElement;
}

const LIT = '[data-slot="guide-scene"] [data-state="now"]:not([data-later] *)';
const ADDED = '[data-slot="guide-scene"] ~ [data-slot="guide-scene"]';

/** The answers, where they sit under the drawing instead of in the bar. */
function answersInPage(scroller: Element) {
  return [...scroller.querySelectorAll('[data-slot="guide-answer"]')].find(
    (answers) =>
      !answers.closest('[data-slot="bottom-bar"]') && answers.getClientRects().length > 0,
  );
}

/**
 * Keeps in sight, over the bar that grows taller with the verdict, the answers still to press, and
 * once one is right what it lit or added.
 */
function keepLitInView(scroller: Element, isDone: boolean) {
  const lit =
    (isDone ? null : answersInPage(scroller)) ??
    scroller.querySelector(ADDED) ??
    scroller.querySelector(LIT);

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

/** Large text can make a table wider than a phone, which then opens on the space being asked. */
function showAskedColumn(scroller: Element | null) {
  const asked = scroller?.querySelector(LIT);
  const table = asked?.closest('[data-slot="guide-table"]');

  if (asked && table) {
    table.scrollLeft += Math.max(
      asked.getBoundingClientRect().right - table.getBoundingClientRect().right,
      0,
    );
  }
}

/**
 * A turn opens at its top, and what a press lit stays in sight. With no sentence to read first, what
 * it asks about is in sight from the start.
 */
export function useSceneInView({ presses, progress: { isDone }, turn }: GuidePlay) {
  const shown = useRef("");
  const lit = presses.length > 0 || turn.tell === null ? `${turn.id}:${presses.length}` : null;

  useLayoutEffect(() => {
    if (shown.current !== turn.id) {
      shown.current = turn.id;
      lessonScroller()?.scrollTo({ top: 0 });
      showAskedColumn(lessonScroller());
    }
  }, [turn.id]);

  useEffect(() => {
    const scroller = lessonScroller();
    return lit !== null && scroller ? keepLitInView(scroller, isDone) : undefined;
  }, [isDone, lit]);
}
