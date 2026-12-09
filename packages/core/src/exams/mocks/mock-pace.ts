import { MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";
import { type MockSectionPace } from "./mock-view-contract";
import { PRACTICE_MINUTES_PER_ANSWER } from "./written-parts";

const MAX_ESSAY_SHARE = 0.5;

type PacedSection = {
  essays: number;
  itemSeconds?: number | null;
  kind?: "listening" | "speaking" | null;
  minutes: number;
  questions: number;
};

/**
 * An essay sharing the clock with questions keeps the time a practice mock gives a written answer,
 * never more than half the clock, and the questions share the rest evenly.
 */
export function getQuestionSeconds({ essays, minutes, questions }: PacedSection): {
  essaySeconds: number;
  questionSeconds: number;
} {
  const seconds = (minutes * MS_PER_MINUTE) / MS_PER_SECOND;

  const essaySeconds =
    essays > 0
      ? Math.min(
          (PRACTICE_MINUTES_PER_ANSWER * MS_PER_MINUTE) / MS_PER_SECOND,
          (seconds * MAX_ESSAY_SHARE) / essays,
        )
      : 0;

  return { essaySeconds, questionSeconds: (seconds - essays * essaySeconds) / questions };
}

/** A recording or a clock on each question already sets the pace, and an essay alone has none. */
export function getSectionPace({
  startedAt,
  ...section
}: PacedSection & { startedAt: Date }): MockSectionPace | null {
  if (section.kind || section.itemSeconds || section.questions === 0) {
    return null;
  }

  return { ...getQuestionSeconds(section), startedAt: startedAt.toISOString() };
}
