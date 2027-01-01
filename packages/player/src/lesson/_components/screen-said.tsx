"use client";

import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { getScreenWords } from "../_utils/company-screen-names";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";

/** A screen reader reads the button someone pressed, then a change to a region already on the page. */
const PRESS_READ_MS = 100;

/** Long enough for it to take the words, which then go: nobody reading on meets them twice. */
const TAKEN_MS = 1000;

/** Each screen someone moves to. The one a lesson opens on is read as the page is. */
function useIsSaying(place: number): boolean {
  const heard = useRef(place);
  const [saying, setSaying] = useState<number | null>(null);

  useEffect(() => {
    if (heard.current === place) {
      return;
    }

    heard.current = place;
    const start = setTimeout(() => setSaying(place), PRESS_READ_MS);
    const end = setTimeout(() => setSaying(null), PRESS_READ_MS + TAKEN_MS);

    return () => {
      clearTimeout(start);
      clearTimeout(end);
    };
  }, [place]);

  return saying === place;
}

/** Continue keeps the focus, so a screen reader hears what each new screen says from here. */
export function ScreenSaid() {
  const t = useExtracted();
  const { lesson } = useLessonPlayerConfig();
  const { state } = useLessonPlayer();
  const isDone = state.phase === "completed";
  const isSaying = useIsSaying(isDone ? state.queue.length : state.position);
  const step = state.steps[state.queue[state.position] ?? ""];

  return (
    <StatusRegion className="sr-only" lang={isDone ? undefined : lesson.language}>
      {isSaying && (isDone ? t("Finished") : getScreenWords(step))}
    </StatusRegion>
  );
}
