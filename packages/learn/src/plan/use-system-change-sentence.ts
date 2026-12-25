import { type ExamDocument } from "@zoonk/core/exams/exam-document";
import { type PathOperation } from "@zoonk/core/plans/path-plan-contract";
import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { useExtracted } from "next-intl";
import { type ChangeEffect, useTopicNames } from "../plan-diff/change-names";

export type SystemChange = Pick<PathChangeView, "kind" | "lessonsKnown"> & {
  effect: ChangeEffect | null;
};

export type PlanChangeContent = SystemChange &
  Pick<PathChangeView, "reason" | "source" | "status"> & {
    examDocument: ExamDocument;
    operations: readonly PathOperation[];
  };

/** A change the plan made by itself says why in one sentence; what moved is the change's effect. */
export function useSystemChangeSentence() {
  const t = useExtracted();
  const topicNames = useTopicNames();

  const skippedSentence = (lessons: number) =>
    t(
      "{lessons, plural, one {Skipped # lesson you already know.} other {Skipped # lessons you already know.}}",
      { lessons },
    );

  const relearnSentence = (topics: readonly string[]) =>
    t(
      "{count, plural, one {{topics} is back in your plan: you missed a question on it.} other {{topics} are back in your plan: you missed questions on them.}}",
      { count: topics.length, topics: topicNames(topics) },
    );

  return function systemChangeSentence(change: SystemChange): string | null {
    if (change.kind === "testedOut") {
      return skippedSentence(change.lessonsKnown);
    }

    if (change.kind !== "relearn") {
      return null;
    }

    const back = relearnSentence(change.effect?.topics ?? []);

    return change.lessonsKnown > 0
      ? t({
          description:
            "[joined-parts] One plan change: {skipped} says the lessons it skipped, {back} the topics that came back.",
          message: "{skipped} {back}",
          values: { back, skipped: skippedSentence(change.lessonsKnown) },
        })
      : back;
  };
}
