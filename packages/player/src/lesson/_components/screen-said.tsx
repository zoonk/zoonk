"use client";

import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { useExtracted } from "next-intl";
import { getScreenWords } from "../_utils/company-screen-names";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";

/** Continue keeps the focus, so a screen reader hears what each new screen says from here. */
export function ScreenSaid() {
  const t = useExtracted();
  const { lesson } = useLessonPlayerConfig();
  const { state } = useLessonPlayer();
  const isDone = state.phase === "completed";

  return (
    <StatusRegion className="sr-only" lang={isDone ? undefined : lesson.language}>
      {isDone ? t("Finished") : getScreenWords(state.steps[state.queue[state.position] ?? ""])}
    </StatusRegion>
  );
}
