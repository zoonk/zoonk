import { buildPracticeGuide } from "../../library/activities/guide/build-practice-guide";
import { gradeTurns } from "../../library/activities/guide/grade-turns";
import { type LessonStepAnswer } from "../contract";
import { playedTurns } from "../lesson-run";
import { type PlayableLibraryStep } from "../playable-lesson";

/**
 * A step with the turns its practice is played in. `missed` leaves only those turns, since each
 * one stands on its own, and all of them when the practice has changed and has none of them now.
 */
export function withPracticeGuide<TStep extends PlayableLibraryStep>(
  step: TStep,
  { language, missed = [] }: { language: string; missed?: readonly string[] },
): TStep {
  const guide =
    step.kind === "activity"
      ? buildPracticeGuide({ content: step.content, language, seed: step.id })
      : null;

  if (!guide) {
    return step;
  }

  const asked = guide.turns.filter((turn) => missed.includes(turn.id));
  return { ...step, guide: asked.length > 0 ? { ...guide, turns: asked } : guide };
}

export function missedTurns(step: PlayableLibraryStep, answer: LessonStepAnswer): string[] {
  const turns = playedTurns(answer);

  return step.kind === "activity" && step.guide && turns
    ? (gradeTurns(step.guide, turns)?.missed ?? [])
    : [];
}

/** The step as it's saved: every read makes its guide again. */
export function withoutGuide(step: PlayableLibraryStep): PlayableLibraryStep {
  if (step.kind !== "activity") {
    return step;
  }

  const { guide: _guide, ...saved } = step;
  return saved;
}
