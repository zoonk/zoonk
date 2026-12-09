import { type StepListItem } from "@/components/public/step-list";
import { type ExampleLessons } from "@/lib/public/examples/example-set";
import { getExtracted } from "next-intl/server";

/** What ends the lessons: a short practice on them, or a conversation in a language plan. */
export type ExampleClosing = "conversation" | "practice";

export const EXAMPLE_LESSON_MINUTES = 6;
export const EXAMPLE_PRACTICE_MINUTES = 4;

const FIRST_MINUTES = 5;
const REVIEW_MINUTES = 3;

/** A plan's next lessons as Today shows them: the first one done, the second up next. */
export async function getExampleSteps({
  closing,
  lessons: {
    titles: [first, second, third],
  },
}: {
  closing: ExampleClosing;
  lessons: ExampleLessons;
}): Promise<{ meter: StepListItem[]; rows: StepListItem[] }> {
  const t = await getExtracted("marketing");

  const done: StepListItem = {
    id: "first",
    kind: "lesson",
    minutes: FIRST_MINUTES,
    state: "done",
    title: first,
  };

  const current: StepListItem = {
    id: "second",
    kind: "lesson",
    minutes: EXAMPLE_LESSON_MINUTES,
    state: "current",
    title: second,
  };

  const review: StepListItem = {
    id: "review",
    kind: "review",
    minutes: REVIEW_MINUTES,
    state: "ahead",
    title: t({
      description: "[noun] Title or type label for a review activity.",
      message: "Review",
    }),
  };

  const later: StepListItem = {
    id: "third",
    kind: "lesson",
    minutes: FIRST_MINUTES,
    state: "ahead",
    title: third,
  };

  const last: StepListItem = {
    id: "closing",
    kind: closing,
    minutes: EXAMPLE_PRACTICE_MINUTES,
    state: "ahead",
    title: closing === "practice" ? t("Practice") : t("Conversation"),
  };

  return { meter: [done, current, later, last], rows: [done, current, review, later, last] };
}
