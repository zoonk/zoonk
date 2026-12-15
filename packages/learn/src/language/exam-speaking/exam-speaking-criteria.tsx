"use client";

import {
  type ExamSpeakingFeedbackView,
  type ExamTaskView,
  type SpeakingCriterionView,
} from "@zoonk/core/language/exam-speaking/speaking-contract";
import { useExtracted } from "next-intl";
import { DetailsDrawer } from "../../_components/details-drawer";
import { useCriterionGloss, useEstimateText, useStandingText } from "./exam-speaking-labels";

type GradedCriterion = {
  criterion: SpeakingCriterionView;
  grade: ExamSpeakingFeedbackView["criteria"][number];
};

function useLevelLine({ examTask }: { examTask: ExamTaskView }): string | null {
  const t = useExtracted();
  const bands = new Set(examTask.criteria.map((criterion) => criterion.levelBand));
  const [band] = bands;
  const numbered = examTask.criteria.every((criterion) => criterion.display === "band");

  if (!numbered || bands.size !== 1 || band === null || band === undefined) {
    return null;
  }

  return t("On these scales, {band} is the {level} level.", {
    band: String(band),
    level: examTask.level,
  });
}

export function CriteriaDetails({
  graded,
  language,
  examTask,
}: {
  graded: readonly GradedCriterion[];
  language: string;
  examTask: ExamTaskView;
}) {
  const t = useExtracted();
  const levelLine = useLevelLine({ examTask });
  const gloss = useCriterionGloss();
  const estimateText = useEstimateText();
  const standingText = useStandingText();

  return (
    <DetailsDrawer label={t("See every criterion")} title={t("By criterion")} trigger="secondary">
      {levelLine && <p className="text-muted-foreground mb-4 text-sm">{levelLine}</p>}
      <ul className="flex flex-col gap-4">
        {graded.map(({ criterion, grade }) => (
          <li className="flex flex-col gap-1 text-sm" key={criterion.key}>
            <p className="font-semibold">
              {t("{criterion} · {estimate} · {standing}", {
                criterion: gloss(criterion),
                estimate: estimateText(grade.estimate),
                standing: standingText(grade.standing, examTask.level),
              })}
            </p>
            <p className="text-muted-foreground text-xs" lang={language}>
              {criterion.name}
            </p>
            <p className="text-muted-foreground">{grade.evidence}</p>
            <p>{grade.tip}</p>
          </li>
        ))}
      </ul>
    </DetailsDrawer>
  );
}
