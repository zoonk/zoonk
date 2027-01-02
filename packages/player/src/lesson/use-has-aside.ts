import { useTutorBuddy } from "../questions/tutor-buddy-context";
import { isLanguageStep, isReadStep } from "./_utils/lesson-steps";
import { useLessonPlayer, useLessonPlayerConfig } from "./lesson-player-context";

/**
 * A few questions with nothing read before them, no map and nobody to ask leave the panel empty on
 * every screen, so the lesson has none, and no toggle for it.
 */
export function useHasAside(): boolean {
  const { lesson, outline } = useLessonPlayerConfig();
  const { state } = useLessonPlayer();
  const buddy = useTutorBuddy();

  const hasRead = Object.values(state.steps).some(
    (step) => step && !isLanguageStep(step) && isReadStep(step),
  );

  return buddy !== null || outline || lesson.summary !== null || hasRead;
}
