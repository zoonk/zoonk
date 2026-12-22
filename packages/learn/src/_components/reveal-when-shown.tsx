"use client";

import { getScrollBehavior } from "@zoonk/ui/lib/scroll-behavior";
import { useEffect, useRef } from "react";
import { getReveal } from "../_utils/reveal-feedback";

/** What the scroll may not leave as a sliver under the header: the question's title and its answers. */
const PROTECTED_PARTS = 'h1, h2, [data-slot="answer-option"], [data-slot="match-entry"]';
const HEADER_FADE = 12;
const ANSWER_GAP = 8;

function scrollerOf(element: HTMLElement): HTMLElement {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);

    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }

  return document.scrollingElement instanceof HTMLElement
    ? document.scrollingElement
    : document.documentElement;
}

/**
 * The part of the scroller the learner sees: the page scrolls under the task's sticky header, and
 * the pinned bar covers its bottom.
 */
function visibleArea(scroller: HTMLElement) {
  const isPage = scroller === document.scrollingElement;
  const box = isPage ? { bottom: window.innerHeight, top: 0 } : scroller.getBoundingClientRect();
  const header = document.querySelector('[data-slot="task-header"]')?.getBoundingClientRect();
  const bar = document.querySelector('[data-slot="bottom-bar"]')?.getBoundingClientRect();

  return {
    bottom: Math.min(box.bottom, bar?.top ?? box.bottom),
    top: isPage ? (header?.bottom ?? 0) : box.top,
  };
}

function reveal(panel: HTMLElement, keepWhole?: string) {
  const scroller = scrollerOf(panel);
  const content = panel.closest("main") ?? document.body;
  const box = panel.getBoundingClientRect();

  const end =
    box.bottom - Number(getComputedStyle(panel).paddingBottom.replace("px", "")) + ANSWER_GAP;

  const parts = keepWhole
    ? [...panel.querySelectorAll(keepWhole)]
    : [...content.querySelectorAll(PROTECTED_PARTS)].filter((part) => !panel.contains(part));

  const { delta, extraRoom } = getReveal({
    chip: null,
    feedback: keepWhole ? { bottom: end, top: end } : box,
    parts: parts
      .map((part) => part.getBoundingClientRect())
      .filter((part) => part.height > 0)
      .map(({ top, bottom }) => ({ bottom, top: keepWhole ? top - HEADER_FADE : top })),
    room: scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop,
    title: null,
    visible: visibleArea(scroller),
  });

  if (keepWhole && extraRoom > 0) {
    panel.style.marginBottom = `${extraRoom}px`;
  }

  if (delta !== 0) {
    scroller.scrollBy({ behavior: getScrollBehavior(), top: delta });
  }
}

/** The bar's rise to a verdict, which shortens the screen above it as it plays. */
async function barRisen() {
  const bar = document.querySelector('[data-slot="bottom-bar"]');
  const rising = bar?.getAnimations({ subtree: true }) ?? [];

  await Promise.allSettled(
    rising.filter((animation) => animation instanceof CSSTransition).map((one) => one.finished),
  );
}

/**
 * Scrolls the element it's placed in into sight once it appears, when it's below the fold or under
 * the pinned bar, by the lesson player's rule (`getReveal`): the whole element shows, and what
 * scrolls away under the header leaves whole. It waits two frames, so the bar holds its new action
 * and a verdict's rise has started, then for that rise to end, so it measures the screen the
 * learner gets.
 */
export function RevealWhenShown({
  fromTop = false,
  keepWhole,
}: {
  fromTop?: boolean;
  /** For a long board, reveal its end and keep these parts together where they pass the header. */
  keepWhole?: string;
}) {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const panel = marker.current?.parentElement;
    let frame = 0;
    let isGone = false;
    let observer: ResizeObserver | undefined;

    if (!panel) {
      return;
    }

    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(async () => {
        await barRisen();

        if (isGone) {
          return;
        }

        if (fromTop) {
          scrollerOf(panel).scrollTo({ top: 0 });
        } else {
          observer = new ResizeObserver(() => reveal(panel, keepWhole));
          observer.observe(panel);
        }
      });
    });

    return () => {
      isGone = true;
      cancelAnimationFrame(frame);
      observer?.disconnect();

      if (keepWhole) {
        panel.style.removeProperty("margin-bottom");
      }
    };
  }, [fromTop, keepWhole]);

  return <span hidden ref={marker} />;
}
