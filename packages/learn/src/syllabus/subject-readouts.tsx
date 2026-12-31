"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { MeterTick } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { CoverageBar } from "../_components/coverage-bar";
import { ShareReadout } from "../_components/share-readout";
import { useFormatProgressShare } from "../_utils/percent";
import { useFormatScore } from "../essay/essay-labels";
import { useMinimumLine } from "../exam/use-subject-score";
import { getMinimumPoints, getMinimumShare } from "../writing/minimum-points";
import { MinimumLegend } from "../writing/points-readout";
import { type WrittenSubject } from "./subject-written-score";
import { type SyllabusSubject } from "./syllabus-types";
import { getSubjectBar } from "./use-subject-progress";

/**
 * The mark a written test's bar has to reach. Levels aren't the board's points, so once an answer is
 * graded in them the line says it can't tell: past the mark, the bar would read as a pass.
 */
function useWrittenMinimum() {
  const t = useExtracted();
  const formatScore = useFormatScore();
  const minimumLine = useMinimumLine();

  return function writtenMinimum({
    answers,
    points,
  }: WrittenSubject): { line: string | null; share: number | null } | null {
    const { max, minimum } = points;

    if (!minimum) {
      return null;
    }

    const needed = getMinimumPoints({ max, minimum });

    if (answers.length === 0 || needed === null) {
      return {
        line: minimumLine(points),
        share: answers.length === 0 ? getMinimumShare({ max, minimum }) : null,
      };
    }

    return {
      line: t("Can’t say yet whether this reaches the {minimum} points needed", {
        minimum: formatScore(needed),
      }),
      share: getMinimumShare({ max, minimum }),
    };
  };
}

/**
 * How far into the subject as the headline ("36%"), what it rests on at the bar's end ("11 of 15 right"), and the bar under both. An exam
 * subject out of the plan keeps its preparation, since the exam still tests it; any other subject
 * out of it has nothing to show. One that's all `written` has the mark to reach on its bar.
 */
export function SubjectReadouts({
  subject,
  written,
}: {
  subject: SyllabusSubject;
  written: WrittenSubject | null;
}) {
  const t = useExtracted();
  const formatShare = useFormatProgressShare();
  const writtenMinimum = useWrittenMinimum();
  const { mastery, preparation } = subject;

  if (preparation === null && subject.notPlannedReason) {
    return null;
  }

  const coverage = getSubjectBar(subject);
  const minimum = written && writtenMinimum(written);

  const said =
    preparation === null
      ? t({
          description: 'How much of the plan is done. {percent} is like "3%".',
          message: "{percent} done",
          values: { percent: formatShare(coverage.studied) },
        })
      : t({
          description:
            'How ready the learner is for their exam, in the words of "Your preparation". {percent} is like "14%".',
          message: "{percent} prepared",
          values: { percent: formatShare(preparation) },
        });

  return (
    <div className="flex flex-col gap-3" data-slot="subject-readouts">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <ShareReadout said={said} share={formatShare(preparation ?? coverage.studied)} />
        {mastery && mastery.answered > 0 && (
          <BigQuantity className="text-xl leading-none">
            {t({
              description:
                'Beside a subject\'s preparation: how many of the questions the learner answered were right, like "11 of 15 right".',
              message: "{correct, number} of {answered, number} right",
              values: { answered: mastery.answered, correct: mastery.correct },
            })}
          </BigQuantity>
        )}
      </div>
      <div className="relative">
        <CoverageBar className="h-2" known={coverage.known} studied={coverage.studied} />
        {minimum && minimum.share !== null && <MeterTick share={minimum.share} />}
      </div>
      {minimum && <MinimumLegend>{minimum.line}</MinimumLegend>}
    </div>
  );
}
