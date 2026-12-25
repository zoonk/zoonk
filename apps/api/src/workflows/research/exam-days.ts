import { type ExamDaysChange } from "@zoonk/core/library/exams/record-exam-days";
import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import { proposeNoticeChangeStep } from "../goals/steps/notice-steps";
import { forEachNoticeGoal } from "./notice-goals";
import { publishWithExamWords } from "./publish-exam-words";
import {
  claimExamDaysLookupStep,
  findExamDaysStep,
  recordExamDaysStep,
  storeExamDaysSourceStep,
} from "./steps/exam-days-step";

/**
 * Looks up the days the organizer set for a shared exam whose notice has none ahead, and moves the
 * plans following it. The goal whose research runs it is left out: its plan is built after.
 */
export async function lookUpExamDays({
  analytics,
  examBlueprintId,
  exceptGoalId = null,
  weekly,
}: {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
  exceptGoalId?: string | null;
  weekly: boolean;
}): Promise<ExamDaysChange> {
  const lookup = await claimExamDaysLookupStep({ examBlueprintId, weekly });

  if (!lookup) {
    return null;
  }

  const { finding, scan } = await findExamDaysStep({ analytics, lookup, weekly });

  // A document the store couldn't download after its retries can't vouch for the days.
  const sourceId = finding.source
    ? await storeExamDaysSourceStep({
        language: lookup.language,
        scan,
        source: finding.source,
      }).catch(
        // oxlint-disable-next-line zoonk/no-silent-catch -- A publisher that won't serve its document leaves the days unvouched until the weekly lookup reads them again.
        () => null,
      )
    : null;

  const change = await publishWithExamWords(
    (deferred) => recordExamDaysStep({ deferred, examBlueprintId, finding, sourceId }),
    analytics,
    "later",
  );

  if (change) {
    await forEachNoticeGoal({
      examBlueprintId,
      exceptGoalId,
      update: (goalId) => proposeNoticeChangeStep({ goalId }),
    });
  }

  return change;
}
