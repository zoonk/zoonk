"use client";

import { type RefObject, useEffect, useRef } from "react";

const TYPE_MS = 45;
const TYPE_JITTER_MS = 45;
const ERASE_MS = 22;
const HOLD_MS = 2400;
const EMPTY_MS = 450;

type Phase = "erase" | "hold" | "type";

/**
 * Types the examples into the empty goal box one after another, erasing each after a pause, and
 * stops as the box takes focus, leaves the screen or the tab hides. Focused, the box shows the whole
 * example it stopped on, so the visitor reads one while they type their own. With reduced motion
 * each example replaces the last whole.
 */
function useTypedExamples({
  examples,
  field,
}: {
  examples: readonly string[];
  field: RefObject<HTMLTextAreaElement | null>;
}) {
  const text = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const words = text.current;
    const box = field.current;

    if (!words || !box || examples.length < 2) {
      return;
    }

    const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

    const letters = examples.map((example) =>
      Array.from(graphemes.segment(example), ({ segment }) => segment),
    );

    const still = globalThis.matchMedia("(prefers-reduced-motion: reduce)");

    let index = 0;
    let shown = letters[0]?.length ?? 0;
    let phase: Phase = "hold";
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inView = false;

    const current = () => letters[index] ?? [];

    const write = () => {
      words.textContent = current().slice(0, shown).join("");
    };

    const canRun = () =>
      inView && !document.hidden && document.activeElement !== box && box.value === "";

    const delayFor = (next: Phase) => {
      if (next === "hold") {
        return HOLD_MS;
      }

      if (next === "erase") {
        return ERASE_MS;
      }

      return TYPE_MS + Math.random() * TYPE_JITTER_MS;
    };

    const step = () => {
      timer = undefined;

      if (!canRun()) {
        return;
      }

      if (phase === "hold" && still.matches) {
        index = (index + 1) % letters.length;
        shown = current().length;
      } else if (phase === "hold") {
        phase = "erase";
      } else if (phase === "erase") {
        shown -= 1;

        if (shown <= 0) {
          shown = 0;
          index = (index + 1) % letters.length;
          phase = "type";
          write();
          timer = setTimeout(step, EMPTY_MS);
          return;
        }
      } else {
        shown += 1;

        if (shown >= current().length) {
          phase = "hold";
        }
      }

      write();
      timer = setTimeout(step, delayFor(phase));
    };

    const stop = () => {
      clearTimeout(timer);
      timer = undefined;
    };

    const resume = () => {
      if (timer === undefined && canRun()) {
        timer = setTimeout(step, delayFor(phase));
      }
    };

    const showWhole = () => {
      stop();
      shown = current().length;
      phase = "hold";
      write();
    };

    const follow = () => (canRun() ? resume() : stop());

    const seen = new IntersectionObserver(([entry]) => {
      inView = entry?.isIntersecting ?? false;
      follow();
    });

    // A page kept for Back returns with the letters it left with, so it starts again from a whole example.
    write();
    seen.observe(box);
    box.addEventListener("focus", showWhole);
    box.addEventListener("blur", follow);
    document.addEventListener("visibilitychange", follow);

    return () => {
      stop();
      seen.disconnect();
      box.removeEventListener("focus", showWhole);
      box.removeEventListener("blur", follow);
      document.removeEventListener("visibilitychange", follow);
    };
  }, [examples, field]);

  return text;
}

/**
 * The empty goal box's example, typed in by itself and changed for the next: what a visitor could
 * write, shown before they write. Every example stays in the cell, hidden, so the box is as tall as
 * its longest one and nothing under it moves as the words change. The page's HTML holds the first
 * example whole.
 */
export function TypedGoalExamples({
  examples,
  field,
}: {
  examples: readonly string[];
  field: RefObject<HTMLTextAreaElement | null>;
}) {
  const text = useTypedExamples({ examples, field });

  return (
    <span className="st-typed">
      {examples.map((example) => (
        <span className="st-typed-room" key={example}>
          {example}
        </span>
      ))}
      <span className="st-typed-line">
        <span ref={text}>{examples[0]}</span>
        {"\u2060"}
        <span className="st-typed-caret" />
      </span>
    </span>
  );
}
