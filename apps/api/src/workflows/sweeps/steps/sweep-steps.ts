import { failAbandonedCalls } from "@zoonk/core/ai-calls/fail-abandoned-calls";
import { purgeExpiredAuthRecords } from "@zoonk/core/auth/purge-expired-auth-records";
import { purgeExpiredVerifications } from "@zoonk/core/auth/purge-expired-verifications";
import { deleteExpiredAttachments } from "@zoonk/core/brands/attachments/delete-expired-attachments";
import { tidyDraftAsks } from "@zoonk/core/brands/draft-asks/tidy-draft-asks";
import { sweepHandovers } from "@zoonk/core/brands/pages/handovers";
import { purgeEvaluationRuns } from "@zoonk/core/evaluation-runs/purge-evaluation-runs";
import { deleteInactiveGuests } from "@zoonk/core/guests/delete-inactive-guests";
import { checkLevelTestAnswers } from "@zoonk/core/language/level-test/check-level-test-answers";
import { listOwedLevelTestBankChecks } from "@zoonk/core/language/level-test/check-level-test-bank";
import { listOwedLevelTestAudio } from "@zoonk/core/language/level-test/prepare-level-test-audio";
import { type FreshnessTarget } from "@zoonk/core/library/exams/check-freshness";
import { listDueFreshnessTargets } from "@zoonk/core/library/exams/freshness-checks";
import { updateInstrumentCourses } from "@zoonk/core/library/instruments/publish-instrument-course";
import { recalibrateItemDifficulties } from "@zoonk/core/library/items/recalibrate-item-difficulty";
import { listOwedSentenceOrders } from "@zoonk/core/library/language/write-owed-sentence-orders";
import { deleteRetiredSteps } from "@zoonk/core/library/lessons/lesson-versions";
import {
  type RemovedPictures,
  listRemovedPictures,
} from "@zoonk/core/library/media/removed-pictures";
import { countOpenReviewFlags } from "@zoonk/core/library/review-flags/flagged-content";
import { listOwedSkillLevels } from "@zoonk/core/library/skills/tag-skill-levels";
import { purgeMemoryFacts } from "@zoonk/core/memory/purge-memory-facts";
import { closeLeftPractice } from "@zoonk/core/practice/close-left-practice";
import { forgetOldPractice } from "@zoonk/core/practice/forget-old-practice";
import { writeTeamTopics } from "@zoonk/core/practice/team-topics";
import { forgetDueLists } from "@zoonk/core/schools/imports/forget-list";
import { tellCostlySchools } from "@zoonk/core/schools/staff/ai-month";
import { countSchoolsUse, listSchoolsToCount } from "@zoonk/core/schools/staff/count-school-use";
import {
  countAbandonedSpokenTakes,
  deleteExpiredSpokenTakes,
} from "@zoonk/core/spoken-takes/spoken-take-sweeps";
import { forgetOldLists } from "@zoonk/core/teams/joining/forget-old-lists";

export async function sweepHandoversStep(): Promise<number> {
  "use step";

  return sweepHandovers();
}

export async function listDueFreshnessTargetsStep(): Promise<FreshnessTarget[]> {
  "use step";

  return listDueFreshnessTargets();
}

export type SweptBatch = { count: number; remaining: boolean };

/** One batch of inactive guests per step, so each step stays within a function's time. */
export async function deleteInactiveGuestsStep(): Promise<SweptBatch> {
  "use step";

  const { deleted } = await deleteInactiveGuests();
  return { count: deleted, remaining: deleted > 0 };
}

/** One batch of learners whose held spoken takes nobody moved past in an hour. */
export async function countAbandonedSpokenTakesStep(): Promise<SweptBatch> {
  "use step";

  const { counted, remaining } = await countAbandonedSpokenTakes();
  return { count: counted, remaining };
}

/** One batch of disputed takes and recordings past retention. */
export async function deleteExpiredSpokenTakesStep(): Promise<SweptBatch> {
  "use step";

  const { deleted, remaining } = await deleteExpiredSpokenTakes();
  return { count: deleted, remaining };
}

/** One batch of the lists schools brought that can no longer be undone, and whether there are more. */
export async function forgetSchoolListsStep(): Promise<boolean> {
  "use step";

  return forgetDueLists();
}

/** What's hard for each team at work, on Mondays. */
export async function writeTeamTopicsStep(): Promise<number> {
  "use step";

  return writeTeamTopics({ now: new Date() });
}

/** A practice somebody left by closing the page ends, and counts when it was long enough. */
export async function closeLeftPracticeStep(): Promise<number> {
  "use step";

  return closeLeftPractice({ now: new Date() });
}

/** What people said in a practice at work goes after 30 days. */
export async function forgetOldPracticeStep(): Promise<number> {
  "use step";

  return forgetOldPractice({ now: new Date() });
}

/** The names and emails of a company's list go once it can't be undone. */
export async function forgetOldListsStep(): Promise<number> {
  "use step";

  return forgetOldLists({ now: new Date() });
}

export async function purgeMemoryFactsStep(): Promise<number> {
  "use step";

  const { purged } = await purgeMemoryFacts();
  return purged;
}

export async function failAbandonedCallsStep(): Promise<number> {
  "use step";

  return failAbandonedCalls();
}

export async function purgeEvaluationRunsStep(): Promise<number> {
  "use step";

  const { purged } = await purgeEvaluationRuns();
  return purged;
}

export async function listOwedLevelTestBankChecksStep(): Promise<
  { language: string; targetLanguage: string }[]
> {
  "use step";

  return listOwedLevelTestBankChecks();
}

export async function listOwedLevelTestAudioStep(): Promise<
  { language: string; targetLanguage: string }[]
> {
  "use step";

  return listOwedLevelTestAudio();
}

export async function listRemovedPicturesStep(): Promise<RemovedPictures[]> {
  "use step";

  return listRemovedPictures();
}

export async function listOwedSentenceOrdersStep(): Promise<string[]> {
  "use step";

  return listOwedSentenceOrders();
}

export async function listOwedSkillLevelsStep(): Promise<string[]> {
  "use step";

  return listOwedSkillLevels();
}

export async function checkLevelTestAnswersStep(): Promise<number> {
  "use step";

  const { removed } = await checkLevelTestAnswers();
  return removed;
}

export async function recalibrateItemDifficultiesStep(): Promise<number> {
  "use step";

  const { recalibrated } = await recalibrateItemDifficulties();
  return recalibrated;
}

export async function updateInstrumentCoursesStep(): Promise<number> {
  "use step";

  return updateInstrumentCourses();
}

export async function countOpenReviewFlagsStep(): Promise<number> {
  "use step";

  return countOpenReviewFlags();
}

export async function deleteRetiredStepsStep(): Promise<number> {
  "use step";

  return deleteRetiredSteps();
}

export async function tidyDraftAsksStep(): Promise<number> {
  "use step";

  return tidyDraftAsks();
}

export async function deleteExpiredAttachmentsStep(): Promise<number> {
  "use step";

  return deleteExpiredAttachments();
}

export async function purgeExpiredVerificationsStep(): Promise<number> {
  "use step";

  const { purged } = await purgeExpiredVerifications();
  return purged;
}

export async function purgeExpiredAuthRecordsStep() {
  "use step";

  return purgeExpiredAuthRecords();
}

export async function listSchoolsToCountStep(): Promise<string[]> {
  "use step";

  return listSchoolsToCount(new Date());
}

/** Our team hears once a month of each school whose AI costs a large part of what it pays. */
export async function tellCostlySchoolsStep(): Promise<void> {
  "use step";

  await tellCostlySchools(new Date());
}

/** Counts, never records: what our team sees of a school. Counting one again replaces its month. */
export async function countSchoolsUseStep(schoolIds: string[]): Promise<void> {
  "use step";

  await countSchoolsUse({ now: new Date(), schoolIds });
}
