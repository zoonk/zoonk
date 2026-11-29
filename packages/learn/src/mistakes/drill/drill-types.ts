import { type StudyQuestion } from "../../session/session-types";

export type Drill = NonNullable<StudyQuestion["drill"]>;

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
