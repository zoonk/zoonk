import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import { checksEachPair } from "../../_components/match-board-state";
import { type StudyQuestion } from "../../session/session-types";

export type Drill = NonNullable<StudyQuestion["drill"]>;

export function offersNotSure({
  drill,
  netScored = false,
  question,
  step,
}: {
  drill: Drill | null;
  netScored?: boolean;
  question: Pick<StudyQuestion, "format" | "key"> | null;
  step?: PlayableLibraryStep;
}) {
  return (
    drill?.kind === "noGuessing" ||
    (netScored && question?.format !== "trueFalse") ||
    question?.format === "typed" ||
    Boolean(question?.key) ||
    step?.kind === "typedAnswer" ||
    step?.kind === "spokenAnswer" ||
    step?.kind === "fillBlank" ||
    Boolean(step && checksEachPair(step))
  );
}

export type LessonHref = (lessonId: string) => string;

/** A blank answer can come from either: Leave blank with Check, or the not-sure button. */
export type AnswerSender = "check" | "notSure";

export function isUnchangedAnswer<Answer>(answer: Answer, sent: Answer): boolean {
  return JSON.stringify(answer) === JSON.stringify(sent);
}

/** An answer sent again unchanged after it failed to save keeps the time it first took: the wait on the failure isn't the learner's. */
export function getSentDurationMs<Answer>({
  answer,
  failed,
  measuredMs,
}: {
  answer: Answer;
  failed: { answer: Answer; durationMs: number } | null;
  measuredMs: number;
}): number {
  return failed && isUnchangedAnswer(answer, failed.answer) ? failed.durationMs : measuredMs;
}

function getDrillIdeas(drill: Drill | null): string[] {
  return drill?.kind === "reteach" ? (drill.lesson?.ideas ?? []) : [];
}

export function isIdeaFirst(drill: Drill | null): boolean {
  return getDrillIdeas(drill).length > 0;
}
