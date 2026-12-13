"use client";

import { type PathProgressView } from "@zoonk/core/view-models/progress/get-progress-view";
import { type SyllabusView } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { useExtracted, useFormatter } from "next-intl";
import { useFormatShare } from "../../_utils/percent";
import { type StudyCount, type getPlanTopics, getStudyCounts } from "./study-counts";

export type Preparation = NonNullable<PathProgressView["preparation"]>;

export type Lessons = SyllabusView["lessons"];

export type PlanTopics = ReturnType<typeof getPlanTopics>;

type PreparationPart = { key: string; label: string; value: string };

function useCountLabel() {
  const t = useExtracted();

  return ({ kind, unit }: StudyCount): string => {
    if (unit === "lessons") {
      return kind === "studied" ? t("Lessons studied") : t("Lessons you already knew");
    }

    return kind === "studied" ? t("Topics studied") : t("Topics you already knew");
  };
}

/** What the number is made of. A part with nothing to show yet has no row. */
export function usePreparationParts({
  lessons,
  preparation,
  topics,
}: {
  lessons: Lessons | null;
  preparation: Preparation;
  topics: PlanTopics | null;
}): PreparationPart[] {
  const t = useExtracted();
  const format = useFormatter();
  const formatShare = useFormatShare();
  const countLabel = useCountLabel();
  const { coverage, mastery, mocks, retention } = preparation.components;

  const counts = getStudyCounts({ coverage, lessons, topics }).map((count): PreparationPart => ({
    key: `${count.unit}-${count.kind}`,
    label: countLabel(count),
    value: t("{done, number} of {total, number}", count),
  }));

  return [
    ...counts,
    ...(mastery.value === null
      ? []
      : [
          {
            key: "mastery" as const,
            label: t({
              description: "[accuracy-rate] The share of answers that were correct.",
              message: "Right answers",
            }),
            value: t("{done, number} of {total, number}", {
              done: mastery.correct,
              total: mastery.answered,
            }),
          },
        ]),
    ...(retention.value === null
      ? []
      : [
          {
            key: "retention" as const,
            label: t("Remembered"),
            value: formatShare(retention.value),
          },
        ]),
    ...(mocks.taken === 0
      ? []
      : [
          {
            key: "mocks" as const,
            label: {
              fullReviews: t("Reviews of every topic"),
              mockExams: t("Mock exams"),
              weeklyChallenges: t("Trickster fights"),
            }[mocks.kind],
            value:
              mocks.kind === "fullReviews"
                ? t({
                    description:
                      '[review-count] How many reviews of every topic the learner has done, beside the label "Reviews of every topic". The count is of reviews.',
                    message: "{reviews, plural, one {# done} other {# done}}",
                    values: { reviews: mocks.taken },
                  })
                : format.number(mocks.taken),
          },
        ]),
  ];
}
