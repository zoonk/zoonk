"use client";

import { type SyllabusSubject } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted } from "next-intl";
import { CoverageBar } from "../_components/coverage-bar";
import { useFormatProgressShare } from "../_utils/percent";

/** Of the subject's lessons, the share studied and the share the learner already knew. */
function getCoverage(subject: SyllabusSubject): { known: number; studied: number } {
  if (subject.lessonsTotal === 0) {
    return { known: 0, studied: 0 };
  }

  const studied = Math.min(1, subject.lessonsDone / subject.lessonsTotal);
  const known = Math.min(1 - studied, subject.lessonsKnown / subject.lessonsTotal);

  return { known, studied };
}

/**
 * How far into the subject as the headline ("36% prepared", or "40% done" where nothing is
 * tested), what it rests on at the bar's end ("11 of 15 right"), and the bar under both. An exam
 * subject out of the plan keeps its preparation, since the exam still tests it; any other subject
 * out of it has nothing to show.
 */
export function SubjectReadouts({ subject }: { subject: SyllabusSubject }) {
  const t = useExtracted();
  const formatShare = useFormatProgressShare();
  const { mastery, preparation } = subject;

  if (preparation === null && subject.notPlannedReason) {
    return null;
  }

  const coverage = preparation === null ? getCoverage(subject) : { known: 0, studied: preparation };

  const headline =
    preparation === null
      ? t({
          description: 'How much of the plan is done. {percent} is like "3%".',
          message: "{percent} done",
          values: { percent: formatShare(coverage.studied) },
        })
      : t({
          description: 'The exam preparation readout. {percent} is like "14%".',
          message: "{percent} prepared",
          values: { percent: formatShare(preparation) },
        });

  return (
    <div className="flex flex-col gap-3" data-slot="subject-readouts">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <span className="text-readout text-4xl leading-none">
          <BigQuantity>{headline}</BigQuantity>
        </span>
        {mastery && mastery.answered > 0 && (
          <span className="text-readout text-xl leading-none">
            <BigQuantity>
              {t({
                description:
                  'Beside a subject\'s preparation: how many of the questions the learner answered were right, like "11 of 15 right".',
                message: "{correct, number} of {answered, number} right",
                values: { answered: mastery.answered, correct: mastery.correct },
              })}
            </BigQuantity>
          </span>
        )}
      </div>
      <CoverageBar className="h-2" known={coverage.known} studied={coverage.studied} />
    </div>
  );
}
