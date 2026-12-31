"use client";

import { type PathProgressView } from "@zoonk/core/view-models/progress/get-progress-view";
import { type SyllabusView } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { useExtracted, useFormatter } from "next-intl";
import { useFormatShare } from "../_utils/percent";
import { useObjectiveScore, useScoreText } from "./lead-score";
import { type StudyCount, type getPlanTopics, getStudyCounts } from "./study-counts";

export type Preparation = NonNullable<PathProgressView["preparation"]>;

export type Lessons = SyllabusView["lessons"];

export type PreparationPart = { key: string; label: string; value: string };

function useCountParts() {
  const t = useExtracted();

  const label = ({ kind, unit }: StudyCount): string => {
    if (unit === "lessons") {
      return kind === "studied" ? t("Lessons studied") : t("Lessons you already knew");
    }

    return kind === "studied" ? t("Topics studied") : t("Topics you already knew");
  };

  return (counts: readonly StudyCount[]): PreparationPart[] =>
    counts.map((count) => ({
      key: `${count.unit}-${count.kind}`,
      label: label(count),
      value: t("{done, number} of {total, number}", count),
    }));
}

function useRightAnswersPart() {
  const t = useExtracted();

  return ({ components: { mastery } }: Preparation): PreparationPart[] =>
    mastery.value === null
      ? []
      : [
          {
            key: "mastery",
            label: t({
              description: "[accuracy-rate] The share of answers that were correct.",
              message: "Right answers",
            }),
            value: t("{done, number} of {total, number}", {
              done: mastery.correct,
              total: mastery.answered,
            }),
          },
        ];
}

/** What an exam's preparation grows with: the topics studied and the answers. */
export function useExamParts({
  preparation,
  showsShare,
  topics,
}: {
  preparation: Preparation;
  /** The preparation itself, where the sheet leads with the score. */
  showsShare: boolean;
  topics: ReturnType<typeof getPlanTopics>;
}): PreparationPart[] {
  const t = useExtracted();
  const formatShare = useFormatShare();
  const countParts = useCountParts();
  const rightAnswersPart = useRightAnswersPart();
  const objective = useObjectiveScore(preparation);
  const scoreText = useScoreText();
  const isTotal = Boolean(preparation.writtenProjection?.combined);

  const share = { key: "share", label: t("Study progress"), value: formatShare(preparation.value) };

  return [
    // What the total adds up, beside the written tests' own rows.
    ...(isTotal && objective
      ? [{ key: "objective", label: objective.name, value: scoreText(objective) }]
      : []),
    ...(showsShare ? [share] : []),
    ...countParts(getStudyCounts({ coverage: preparation.components.coverage, topics })),
    ...rightAnswersPart(preparation),
  ];
}

/** What a goal's progress counts, then what shows how well the learner knows it. */
export function useProgressParts({
  lessons,
  preparation,
}: {
  lessons: Lessons | null;
  preparation: Preparation;
}): PreparationPart[] {
  const t = useExtracted();
  const format = useFormatter();
  const formatShare = useFormatShare();
  const countParts = useCountParts();
  const rightAnswersPart = useRightAnswersPart();
  const { coverage, mocks, retention } = preparation.components;

  const remembered =
    retention.value === null
      ? []
      : [{ key: "retention", label: t("Remembered"), value: formatShare(retention.value) }];

  const testLabel = {
    fullReviews: t("Reviews of every topic"),
    mockExams: t("Mock exams"),
    weeklyChallenges: t("Trickster fights"),
  }[mocks.kind];

  const tests =
    mocks.taken === 0
      ? []
      : [
          {
            key: "mocks",
            label: testLabel,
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
        ];

  return [
    ...countParts(getStudyCounts({ coverage, lessons })),
    ...rightAnswersPart(preparation),
    ...remembered,
    ...tests,
  ];
}
