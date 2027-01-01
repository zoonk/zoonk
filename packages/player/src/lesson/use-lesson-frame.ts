"use client";

import { isDrawnTry } from "./_utils/drawn-steps";
import { isReadStep } from "./_utils/lesson-steps";
import { useCompletionProps } from "./completion/use-completion-props";
import { isHeardStep } from "./heard/heard-step";
import { useLessonPlayer, useLessonPlayerConfig } from "./lesson-player-context";

/** A saved lesson's end tells its story, which draws the header with the story's dots. */
export function useStoryHeader(): boolean {
  const { slots } = useLessonPlayerConfig();
  const props = useCompletionProps();

  return Boolean(
    !slots.completionKeepsHeader && props?.completion.status === "saved" && props.completion.result,
  );
}

/**
 * Reading screens and the map sit on a teacher's dotted paper; questions keep a plain ground for
 * their answers. A language lesson's screens are plain too, except its summary, which looks the
 * same in every lesson.
 */
export function useDotPaper(): boolean {
  const { companyScreens, lesson } = useLessonPlayerConfig();
  const { screen, state } = useLessonPlayer();

  if (companyScreens || state.run.status === "refused" || state.phase === "completed") {
    return false;
  }

  if (lesson.targetLanguage) {
    return state.phase !== "map" && screen.step?.kind === "summary";
  }

  return (
    state.phase === "map" ||
    Boolean(
      screen.step &&
      isReadStep(screen.step) &&
      !isHeardStep(screen.step) &&
      !isDrawnTry(screen.step),
    )
  );
}
