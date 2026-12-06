"use client";

import {
  type ExamSpeakingFeedbackView,
  type SpeakingCriterionView,
} from "@zoonk/core/language/exam-speaking/speaking-contract";
import { useExtracted } from "next-intl";
import { DetailsDrawer } from "../../_components/details-drawer";
import { useEstimateText, useStandingText } from "./exam-speaking-labels";

type GradedCriterion = {
  criterion: SpeakingCriterionView;
  grade: ExamSpeakingFeedbackView["criteria"][number];
};

export function CriteriaDetails({
  graded,
  level,
}: {
  graded: readonly GradedCriterion[];
  level: string;
}) {
  const t = useExtracted();
  const estimateText = useEstimateText();
  const standingText = useStandingText();

  return (
    <DetailsDrawer label={t("See every criterion")} title={t("By criterion")}>
      <ul className="flex flex-col gap-4">
        {graded.map(({ criterion, grade }) => (
          <li className="flex flex-col gap-1 text-sm" key={criterion.key}>
            <p className="font-semibold">
              {t("{criterion} · {estimate} · {standing}", {
                criterion: criterion.name,
                estimate: estimateText(grade.estimate),
                standing: standingText(grade.standing, level),
              })}
            </p>
            <p className="text-muted-foreground">{grade.evidence}</p>
            <p>{grade.tip}</p>
          </li>
        ))}
      </ul>
    </DetailsDrawer>
  );
}
