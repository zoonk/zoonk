import { startFreshnessCheck } from "@/lib/freshness";
import { createHook } from "workflow";
import { start } from "workflow/api";
import { listOwedMediaChecksStep } from "../_shared/media-check-steps";
import { repeatUntil } from "../_shared/repeat-until";
import { startOnce } from "../_shared/run-token";
import { startSpeechClipChecks } from "../audio/start-speech-clip-checks";
import { followUpsWorkflow, getFollowUpsToken } from "../follow-ups/follow-ups-workflow";
import { listLearnersWithOldFollowUpsStep } from "../follow-ups/steps/follow-up-steps";
import { startMockSupply } from "../goals/mock-questions-workflow";
import { listDueMockGoalsStep } from "../goals/steps/mock-question-steps";
import { listNoticeRepairBlueprintsStep } from "../goals/steps/notice-steps";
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
import { startOwedMindMapRedraws } from "../mind-maps/start-owed-mind-map-redraws";
import { checkOwedPlanMembers } from "../plans/member-check-workflow";
import { updateCoursesBehind } from "../products/product-releases";
import {
  examNoticePlansWorkflow,
  getExamNoticePlansToken,
} from "../research/exam-notice-plans-workflow";
import { flaggedContentWorkflow } from "../review-flags/flagged-content-workflow";
import {
  checkLevelTestAnswersStep,
  countAbandonedSpokenTakesStep,
  countOpenReviewFlagsStep,
  deleteExpiredSpokenTakesStep,
  deleteInactiveGuestsStep,
  deleteRetiredStepsStep,
  listDueFreshnessTargetsStep,
  listOwedLevelTestAudioStep,
  listOwedLevelTestBankChecksStep,
  listOwedSentenceOrdersStep,
  listOwedSkillLevelsStep,
  purgeEvaluationRunsStep,
  purgeExpiredAuthRecordsStep,
  purgeExpiredVerificationsStep,
  purgeMemoryFactsStep,
  recalibrateItemDifficultiesStep,
} from "./steps/sweep-steps";

const MAX_GUEST_BATCHES = 20;
const MAX_SPOKEN_TAKE_BATCHES = 20;

type SweepCounts = {
  accessRecordsPurged: number;
  courseReleaseUpdates: number;
  sessionsPurged: number;
  evaluationRunsPurged: number;
  flaggedContentStarted: boolean;
  followUpsStarted: number;
  freshnessChecks: number;
  guestsDeleted: number;
  itemsRecalibrated: number;
  levelTestAudio: number;
  levelTestBankChecks: number;
  levelTestQuestionsRemoved: number;
  memberChecks: number;
  memoryFactsPurged: number;
  oauthRecordsPurged: number;
  pictureChecks: number;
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

function countOf(result: PromiseSettledResult<number>): number {
  return result.status === "fulfilled" ? result.value : 0;
}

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

async function deleteGuests(): Promise<number> {
  const { total } = await repeatUntil<{ deleted: number; total: number }>({
    done: ({ deleted }) => deleted === 0,
    run: async (previous) => {
      const deleted = await deleteInactiveGuestsStep();
      return { deleted, total: (previous?.total ?? 0) + deleted };
    },
    times: MAX_GUEST_BATCHES,
  });

  return total;
}

/** Held spoken takes left behind count, as an abandoned wrong take always has. */
async function countAbandonedSpokenTakes(): Promise<number> {
  const { total } = await repeatUntil<{ remaining: boolean; total: number }>({
    done: ({ remaining }) => !remaining,
    run: async (previous) => {
      const { counted, remaining } = await countAbandonedSpokenTakesStep();
      return { remaining, total: (previous?.total ?? 0) + counted };
    },
    times: MAX_SPOKEN_TAKE_BATCHES,
  });

  return total;
}

async function deleteExpiredSpokenTakes(): Promise<number> {
  const { total } = await repeatUntil<{ remaining: boolean; total: number }>({
    done: ({ remaining }) => !remaining,
    run: async (previous) => {
      const { deleted, remaining } = await deleteExpiredSpokenTakesStep();
      return { remaining, total: (previous?.total ?? 0) + deleted };
    },
    times: MAX_SPOKEN_TAKE_BATCHES,
  });

  return total;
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

async function sweep(): Promise<SweepCounts> {
  const [
    checks,
    guests,
    facts,
    runs,
    items,
    flagged,
    retired,
    verifications,
    access,
    followUps,
    courseReleases,
    pictures,
    speechClips,
    levelTestBanks,
    levelTestAudio,
    levelTestAnswers,
    sentenceOrders,
    skillLevels,
    memberChecks,
    spokenTakesCounted,
    spokenTakesDeleted,
    silentAudio,
  ] = await Promise.allSettled([
    checkFreshness(),
    deleteGuests(),
    purgeMemoryFactsStep(),
    purgeEvaluationRunsStep(),
    recalibrateItemDifficultiesStep(),
    rewriteFlaggedContent(),
    deleteRetiredStepsStep(),
    purgeExpiredVerificationsStep(),
    purgeExpiredAuthRecordsStep(),
    startOldFollowUps(),
    // Also catches an update whose start failed.
    updateCoursesBehind(),
    checkOwedPictures(),
    checkOwedSpeechClips(),
    checkOwedLevelTestBanks(),
    voiceOwedLevelTestAudio(),
    checkLevelTestAnswersStep(),
    writeOwedSentenceOrders(),
    tagOwedSkillLevels(),
    checkOwedPlanMembers(),
    countAbandonedSpokenTakes(),
    deleteExpiredSpokenTakes(),
    voiceSilentAudio(),
    startOwedMindMapRedraws(),
    startExamNoticeRepairs(),
    listDueMockGoalsStep().then((goals) => Promise.all(goals.map((goal) => startMockSupply(goal)))),
  ]);

  return {
    accessRecordsPurged: access.status === "fulfilled" ? access.value.recordsPurged : 0,
    courseReleaseUpdates: countOf(courseReleases),
    evaluationRunsPurged: countOf(runs),
    flaggedContentStarted: flagged.status === "fulfilled" && flagged.value,
    followUpsStarted: countOf(followUps),
    freshnessChecks: countOf(checks),
    guestsDeleted: countOf(guests),
    itemsRecalibrated: countOf(items),
    levelTestAudio: countOf(levelTestAudio),
    levelTestBankChecks: countOf(levelTestBanks),
    levelTestQuestionsRemoved: countOf(levelTestAnswers),
    memberChecks: countOf(memberChecks),
    memoryFactsPurged: countOf(facts),
    oauthRecordsPurged: access.status === "fulfilled" ? access.value.oauthRecordsPurged : 0,
    pictureChecks: countOf(pictures),
    retiredStepsDeleted: countOf(retired),
    sentenceOrders: countOf(sentenceOrders),
    sessionsPurged: access.status === "fulfilled" ? access.value.sessionsPurged : 0,
    silentAudio: countOf(silentAudio),
    skillLevels: countOf(skillLevels),
    speechClipChecks: countOf(speechClips),
    spokenTakesCounted: countOf(spokenTakesCounted),
    spokenTakesDeleted: countOf(spokenTakesDeleted),
    verificationsPurged: countOf(verifications),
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
