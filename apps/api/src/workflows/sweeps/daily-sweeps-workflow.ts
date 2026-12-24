import { startFreshnessCheck } from "@/lib/freshness";
import { createHook } from "workflow";
import { start } from "workflow/api";
import { listOwedMediaChecksStep } from "../_shared/media-check-steps";
import { startOnce } from "../_shared/run-token";
import { settleEach } from "../_shared/workflow-report";
import { startSpeechClipChecks } from "../audio/start-speech-clip-checks";
import { checkOwedDocuments, readDueDocuments } from "../brands/documents/start-document-reading";
import { startDueOpenings } from "../brands/openings/start-openings";
import { checkBrandDomains } from "../brands/pages/domain-sweep";
import { findOwedLogos } from "../brands/pages/logo-sweep";
import { startOwedBrandPages } from "../brands/pages/page-sweep";
import { followUpsWorkflow, getFollowUpsToken } from "../follow-ups/follow-ups-workflow";
import { listLearnersWithOldFollowUpsStep } from "../follow-ups/steps/follow-up-steps";
import { startMockSupply } from "../goals/mock-questions-workflow";
import { listDueMockGoalsStep } from "../goals/steps/mock-question-steps";
import { listNoticeRepairBlueprintsStep } from "../goals/steps/notice-steps";
import { redrawRemovedPicturesWorkflow } from "../images/redraw-removed-pictures-workflow";
import { startPictureChecks } from "../images/start-picture-checks";
import {
  getLevelTestAudioToken,
  levelTestAudioWorkflow,
} from "../language/level-test-audio-workflow";
import {
  getLevelTestBankCheckToken,
  levelTestBankCheckWorkflow,
} from "../language/level-test-bank-check-workflow";
import {
  getSentenceOrdersToken,
  sentenceOrdersWorkflow,
} from "../language/sentence-orders-workflow";
import { SILENT_AUDIO_TOKEN, silentAudioWorkflow } from "../language/silent-audio-workflow";
import { getSkillLevelsToken, skillLevelsWorkflow } from "../language/skill-levels-workflow";
import { listSilentAudioStep } from "../language/steps/silent-audio-steps";
import { getLessonClipsToken, lessonClipsWorkflow } from "../lessons/lesson-clips-workflow";
import { listLessonsOwingClipsStep } from "../lessons/steps/lesson-clips-steps";
import { startOwedMindMapRedraws } from "../mind-maps/start-owed-mind-map-redraws";
import { releaseEndedMapsStep } from "../mind-maps/steps/chapter-mind-map-steps";
import { writeOwedGoalConnections } from "../plans/goal-connections-workflow";
import { updateCoursesBehind } from "../products/product-releases";
import {
  examNoticePlansWorkflow,
  getExamNoticePlansToken,
} from "../research/exam-notice-plans-workflow";
import { flaggedContentWorkflow } from "../review-flags/flagged-content-workflow";
import { forgetSchoolLists } from "../schools/forget-school-lists";
import { countAbandonedSpokenTakes, deleteExpiredSpokenTakes, deleteGuests } from "./batch-sweeps";
import { startOwedExamWords } from "./exam-wording-sweep-workflow";
import {
  checkLevelTestAnswersStep,
  countOpenReviewFlagsStep,
  deleteRetiredStepsStep,
  failAbandonedCallsStep,
  listDueFreshnessTargetsStep,
  listOwedLevelTestAudioStep,
  listOwedLevelTestBankChecksStep,
  listOwedSentenceOrdersStep,
  listOwedSkillLevelsStep,
  listRemovedPicturesStep,
  purgeEvaluationRunsStep,
  purgeExpiredAuthRecordsStep,
  purgeExpiredVerificationsStep,
  purgeMemoryFactsStep,
  recalibrateItemDifficultiesStep,
  sweepHandoversStep,
  updateInstrumentCoursesStep,
} from "./steps/sweep-steps";

type SweepCounts = {
  abandonedAiCalls: number;
  accessRecordsPurged: number;
  courseReleaseUpdates: number;
  sessionsPurged: number;
  evaluationRunsPurged: number;
  flaggedContentStarted: boolean;
  followUpsStarted: number;
  freshnessChecks: number;
  guestsDeleted: number;
  itemsRecalibrated: number;
  lessonClips: number;
  levelTestAudio: number;
  levelTestBankChecks: number;
  levelTestQuestionsRemoved: number;
  memoryFactsPurged: number;
  oauthRecordsPurged: number;
  pictureChecks: number;
  pictureRedraws: number;
  speechClipChecks: number;
  retiredStepsDeleted: number;
  sentenceOrders: number;
  silentAudio: number;
  skillLevels: number;
  spokenTakesCounted: number;
  spokenTakesDeleted: number;
  verificationsPurged: number;
};

export type DailySweepsResult =
  | { runId: string; status: "alreadyRan" }
  | (SweepCounts & { status: "swept" });

async function checkFreshness(): Promise<number> {
  const targets = await listDueFreshnessTargetsStep();
  await Promise.all(targets.map((target) => startFreshnessCheck(target)));

  return targets.length;
}

/** Owed work whose start failed, such as an API that didn't answer the learner's request. */
async function startOldFollowUps(): Promise<number> {
  const userIds = await listLearnersWithOldFollowUpsStep();

  await Promise.all(
    userIds.map((userId) => startOnce(followUpsWorkflow, [{ userId }], getFollowUpsToken(userId))),
  );

  return userIds.length;
}

async function checkOwedPictures(): Promise<number> {
  const assetIds = await listOwedMediaChecksStep("image");
  await startPictureChecks({ assetIds });

  return assetIds.length;
}

/** A picture whose drawings all failed their check gets another try a day later, a few times. */
async function redrawRemovedPictures(): Promise<number> {
  const lessons = await listRemovedPicturesStep();

  await Promise.all(
    lessons.map(({ contentScope, lessonId, stepIds }) =>
      start(redrawRemovedPicturesWorkflow, [{ analytics: { contentScope }, lessonId, stepIds }]),
    ),
  );

  return lessons.length;
}

async function checkOwedSpeechClips(): Promise<number> {
  const assetIds = await listOwedMediaChecksStep("audio");
  await startSpeechClipChecks({ assetIds });

  return assetIds.length;
}

async function checkOwedLevelTestBanks(): Promise<number> {
  const pairs = await listOwedLevelTestBankChecksStep();

  await Promise.all(
    pairs.map((pair) =>
      startOnce(levelTestBankCheckWorkflow, [{ pair }], getLevelTestBankCheckToken(pair)),
    ),
  );

  return pairs.length;
}

/** A bank whose listening passages a run couldn't all voice gets another try each day, up to three. */
async function voiceOwedLevelTestAudio(): Promise<number> {
  const pairs = await listOwedLevelTestAudioStep();

  await Promise.all(
    pairs.map((pair) =>
      startOnce(levelTestAudioWorkflow, [{ pair }], getLevelTestAudioToken(pair)),
    ),
  );

  return pairs.length;
}

async function writeOwedSentenceOrders(): Promise<number> {
  const lessonIds = await listOwedSentenceOrdersStep();

  await Promise.all(
    lessonIds.map((lessonId) =>
      startOnce(
        sentenceOrdersWorkflow,
        [{ lessonId, wait: "later" }],
        getSentenceOrdersToken(lessonId),
      ),
    ),
  );

  return lessonIds.length;
}

/** A word or sentence the lesson write couldn't voice gets another try each day until it has one. */
async function voiceSilentAudio(): Promise<number> {
  const items = await listSilentAudioStep();

  if (items.length > 0) {
    await startOnce(silentAudioWorkflow, [{ items }], SILENT_AUDIO_TOKEN);
  }

  return items.length;
}

/** A screen whose lines a publish couldn't voice, or one a staff fix wrote, gets another try each day. */
async function voiceOwedLessonClips(): Promise<number> {
  const lessonIds = await listLessonsOwingClipsStep();

  await Promise.all(
    lessonIds.map((lessonId) =>
      startOnce(lessonClipsWorkflow, [{ lessonId }], getLessonClipsToken(lessonId)),
    ),
  );

  return lessonIds.length;
}

/** Also tags the content written before skills had levels. */
async function tagOwedSkillLevels(): Promise<number> {
  const skillIds = await listOwedSkillLevelsStep();

  if (skillIds.length > 0) {
    await startOnce(
      skillLevelsWorkflow,
      [{ skillIds, wait: "later" }],
      getSkillLevelsToken("sweep"),
    );
  }

  return skillIds.length;
}

async function rewriteFlaggedContent(): Promise<boolean> {
  const open = await countOpenReviewFlagsStep();

  if (open === 0) {
    return false;
  }

  await start(flaggedContentWorkflow, [{}]);
  return true;
}

/** A notice's reading repairs its plans as it lands; this catches the ones that repair missed. */
async function startExamNoticeRepairs(): Promise<void> {
  let after: string | null = null;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts after the last blueprint.
    const ids = await listNoticeRepairBlueprintsStep(after);

    // oxlint-disable-next-line no-await-in-loop -- Start the page before loading more work.
    await Promise.all(
      ids.map((examBlueprintId) =>
        startOnce(
          examNoticePlansWorkflow,
          [{ examBlueprintId }],
          getExamNoticePlansToken(examBlueprintId),
        ),
      ),
    );

    after = ids.at(-1) ?? null;
  } while (after);
}

const NOTHING_PURGED = { oauthRecordsPurged: 0, recordsPurged: 0, sessionsPurged: 0 };

/** A branch that failed was reported by `settleEach` and counts as nothing done. */
function countOf(count: number | undefined): number {
  return count ?? 0;
}

async function sweep(): Promise<SweepCounts> {
  const swept = await settleEach({
    abandonedAiCalls: failAbandonedCallsStep(),
    access: purgeExpiredAuthRecordsStep(),
    brandDocumentChecks: checkOwedDocuments(),
    brandDocuments: readDueDocuments(),
    brandDomains: checkBrandDomains(),
    brandHandovers: sweepHandoversStep(),
    brandLogos: findOwedLogos(),
    brandOpenings: startDueOpenings(),
    brandPages: startOwedBrandPages(),
    checks: checkFreshness(),
    courseReleases: updateCoursesBehind(),
    examNoticeRepairs: startExamNoticeRepairs(),
    examWords: startOwedExamWords(),
    facts: purgeMemoryFactsStep(),
    flagged: rewriteFlaggedContent(),
    followUps: startOldFollowUps(),
    goalConnections: writeOwedGoalConnections(),
    guests: deleteGuests(),
    instrumentCourses: updateInstrumentCoursesStep(),
    items: recalibrateItemDifficultiesStep(),
    lessonClips: voiceOwedLessonClips(),
    levelTestAnswers: checkLevelTestAnswersStep(),
    levelTestAudio: voiceOwedLevelTestAudio(),
    levelTestBanks: checkOwedLevelTestBanks(),
    mindMapRedraws: startOwedMindMapRedraws(),
    mindMapRuns: releaseEndedMapsStep(),
    mockSupply: listDueMockGoalsStep().then((goals) =>
      Promise.all(goals.map((goal) => startMockSupply(goal))),
    ),
    pictureRedraws: redrawRemovedPictures(),
    pictures: checkOwedPictures(),
    retired: deleteRetiredStepsStep(),
    runs: purgeEvaluationRunsStep(),
    schoolLists: forgetSchoolLists(),
    sentenceOrders: writeOwedSentenceOrders(),
    silentAudio: voiceSilentAudio(),
    skillLevels: tagOwedSkillLevels(),
    speechClips: checkOwedSpeechClips(),
    spokenTakesCounted: countAbandonedSpokenTakes(),
    spokenTakesDeleted: deleteExpiredSpokenTakes(),
    verifications: purgeExpiredVerificationsStep(),
  });

  const access = swept.access ?? NOTHING_PURGED;

  return {
    abandonedAiCalls: countOf(swept.abandonedAiCalls),
    accessRecordsPurged: access.recordsPurged,
    courseReleaseUpdates: countOf(swept.courseReleases),
    evaluationRunsPurged: countOf(swept.runs),
    flaggedContentStarted: swept.flagged === true,
    followUpsStarted: countOf(swept.followUps),
    freshnessChecks: countOf(swept.checks),
    guestsDeleted: countOf(swept.guests),
    itemsRecalibrated: countOf(swept.items),
    lessonClips: countOf(swept.lessonClips),
    levelTestAudio: countOf(swept.levelTestAudio),
    levelTestBankChecks: countOf(swept.levelTestBanks),
    levelTestQuestionsRemoved: countOf(swept.levelTestAnswers),
    memoryFactsPurged: countOf(swept.facts),
    oauthRecordsPurged: access.oauthRecordsPurged,
    pictureChecks: countOf(swept.pictures),
    pictureRedraws: countOf(swept.pictureRedraws),
    retiredStepsDeleted: countOf(swept.retired),
    sentenceOrders: countOf(swept.sentenceOrders),
    sessionsPurged: access.sessionsPurged,
    silentAudio: countOf(swept.silentAudio),
    skillLevels: countOf(swept.skillLevels),
    speechClipChecks: countOf(swept.speechClips),
    spokenTakesCounted: countOf(swept.spokenTakesCounted),
    spokenTakesDeleted: countOf(swept.spokenTakesDeleted),
    verificationsPurged: countOf(swept.verifications),
  };
}

/** `executionId` is Vercel's id for one scheduled run, the same in every delivery of it. */
export async function dailySweepsWorkflow({
  executionId,
}: {
  executionId: string;
}): Promise<DailySweepsResult> {
  "use workflow";

  // Vercel can deliver a run again until a day after it was due, and that start can wait in the
  // workflow queue for another day, so the token stays taken for a week from this claim; `using`
  // or `claimRunToken` would free it when the run ends.
  const scheduledRun = createHook({ minRetention: "7d", token: `daily-sweeps:${executionId}` });

  const conflict = await scheduledRun.getConflict();

  if (conflict) {
    return { runId: conflict.runId, status: "alreadyRan" };
  }

  return { ...(await sweep()), status: "swept" };
}
