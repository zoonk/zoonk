"use client";

import { watchLayout } from "@zoonk/ui/lib/watch-layout";
import { useLayoutEffect, useRef } from "react";
import { LESSON_CONTENT_ID } from "../../lesson/_utils/lesson-focus";

/**
 * A second miss's bar over the bar at rest: its verdict row, Explain's row and their space, then the
 * right sentence with the learner's slip struck in it and the reason, as many lines as they take.
 */
const VERDICT_ROWS_REM = 9;
const REASON_LINE_REM = 1.625;
const ANSWER_LINE_REM = 1.75;
const ROMANIZATION_REM = 1;
const CHAR_REM = 0.55;
const STRUCK_SHARE = 1.4;

function pixels(value: string) {
  return Number(value.replace("px", "")) || 0;
}

function remToPx(rem: number) {
  return rem * pixels(getComputedStyle(document.documentElement).fontSize);
}

function lineCount({ chars, width }: { chars: number; width: number }) {
  return Math.max(1, Math.ceil(remToPx(chars * CHAR_REM) / width));
}

function verdictRoom({
  answer,
  reason,
  romanized,
  width,
}: {
  answer: string;
  reason: string;
  romanized: boolean;
  width: number;
}) {
  const answerLines = lineCount({ chars: answer.length * STRUCK_SHARE, width });
  const reasonLines = reason ? lineCount({ chars: reason.length, width }) : 0;

  return remToPx(
    VERDICT_ROWS_REM +
      (romanized ? ROMANIZATION_REM : 0) +
      reasonLines * REASON_LINE_REM +
      (answerLines - 1) * ANSWER_LINE_REM,
  );
}

function bottomOf(element: Element) {
  return element.getBoundingClientRect().bottom;
}

/**
 * Earlier lines leave through the top, whole, until the tallest verdict fits under the bank: the
 * bank rises with the bar into that room, and nothing above it moves. A restored verdict already has its bar, so
 * only reserve room for it once editing resumes.
 */
export function useLinesThatFit({
  answer,
  atRest,
  reason,
  romanized,
}: {
  answer: string;
  atRest: boolean;
  reason: string;
  romanized: boolean;
}) {
  const stripRef = useRef<HTMLOListElement>(null);
  const measuredAtRest = useRef(false);

  useLayoutEffect(() => {
    const strip = stripRef.current;
    const layout = strip?.closest("[data-slot=interactive-step-layout]");
    const scroller = document.querySelector(`#${LESSON_CONTENT_ID}`);

    if (!strip || !layout || !scroller || (!atRest && measuredAtRest.current)) {
      return;
    }

    const fit = () => {
      const answerRow = layout.querySelector("[data-slot=word-answer]");
      const bank = layout.querySelector("[data-slot=word-bank]");
      const bar = document.querySelector("[data-slot=bottom-bar]");

      if (!answerRow || !bank || layout.getClientRects().length === 0) {
        return;
      }

      const lines = [...strip.children].filter((line) => line instanceof HTMLElement);

      for (const line of lines) {
        line.hidden = false;
      }

      const { paddingBottom, rowGap } = getComputedStyle(layout);
      const gap = pixels(rowGap);
      const padding = pixels(paddingBottom);
      const lineGap = pixels(getComputedStyle(strip).rowGap);
      const bankTop = bank.getBoundingClientRect().top;

      const shownBottom = Math.min(
        bottomOf(scroller),
        bar?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY,
      );

      let room =
        shownBottom - bottomOf(bank) - padding + Math.max(0, bankTop - bottomOf(answerRow) - gap);

      measuredAtRest.current = atRest;

      const needed = atRest
        ? verdictRoom({ answer, reason, romanized, width: layout.clientWidth })
        : 0;

      for (const line of lines) {
        if (room >= needed) {
          break;
        }

        room += line.getBoundingClientRect().height + lineGap;
        line.hidden = true;
      }
    };

    return watchLayout(fit, [scroller]);
  }, [answer, atRest, reason, romanized]);

  return stripRef;
}
