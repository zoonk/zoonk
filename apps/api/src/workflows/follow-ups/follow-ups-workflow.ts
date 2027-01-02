import { startLevelTestBank } from "@/lib/level-test-bank";
import { type OwedFollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import { getCallWritingKey } from "@zoonk/core/language/conversations/call-writing-contract";
import { createHook } from "workflow";
import { start } from "workflow/api";
import { retryPlanConflicts } from "../_shared/plan-conflict-retry";
import { repeatUntil } from "../_shared/repeat-until";
import { startOnce } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { startSpeechClipChecks } from "../audio/start-speech-clip-checks";
import { startDocumentReading } from "../brands/documents/start-document-reading";
import { startDraftAsk } from "../brands/draft-asks/start-draft-ask";
import { waitsForCompany } from "../brands/waits-for-company";
import { callContentWorkflow } from "../calls/call-content-workflow";
import { getPreparationToken } from "../courses/outline-tokens";
import { getGoalRebuildAsk } from "../goals/goal-rebuild-ask";
import { startMockSupply } from "../goals/mock-questions-workflow";
import { placementItemsWorkflow } from "../goals/placement-items-workflow";
import { prepareGoal } from "../goals/prepare-goal";
import { rebuildGoalCurriculumWorkflow } from "../goals/rebuild-goal-curriculum-workflow";
import { replenishLevelTestChecksWorkflow } from "../language/replenish-level-test-checks";
import {
  getSentenceOrdersToken,
  sentenceOrdersWorkflow,
} from "../language/sentence-orders-workflow";
import { getLessonContentHookToken } from "../lessons/lesson-content-result";
import { type LessonContentInput, lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { startApprovedRewrites } from "../lessons/start-approved-rewrites";
import { toChapterMindMapInput } from "../mind-maps/chapter-mind-map-input";
import { chapterMindMapWorkflow } from "../mind-maps/chapter-mind-map-workflow";
import { getChapterMindMapToken, getMindMapRequestToken } from "../mind-maps/map-tokens";
import { mindMapRequestWorkflow } from "../mind-maps/mind-map-request-workflow";
import { startRoleBrands } from "../people/role-brands-workflow";
import { layPlanOut } from "../plans/topic-lessons";
import { startResearchUploadAnswer } from "../research/answer-research-upload-workflow";
import {
  examNoticePlansWorkflow,
  getExamGraphFixPlansToken,
} from "../research/exam-notice-plans-workflow";
import { sourceVisibilityWorkflow } from "../research/source-visibility-workflow";
import { startOrResumeResearch } from "../research/start-or-resume-research";
import { waitForMaterialReading } from "../research/wait-for-material-reading";
import { sessionPreparationWorkflow } from "../sessions/session-preparation-workflow";
import { startTeamsJob } from "../teams/start-teams-job";
import { backgroundTaskWorkflow, getBackgroundTaskToken } from "./background-task-workflow";
import { placeExamSkills } from "./place-exam-skills";
import { settleHandedInMock } from "./settle-handed-in-mock";
import { settleSessionDayStep } from "./steps/background-task-steps";
import { catchUpMockReplanStep } from "./steps/catch-up-mock-replan-step";
import { expirePersonPageStep } from "./steps/expire-person-page-step";
import {
  endFollowUpStep,
  listFollowUpsStep,
  requestLessonWritingStep,
  requestOwedMindMapStep,
} from "./steps/follow-up-steps";
import { keepGooglePhotoStep } from "./steps/keep-google-photo-step";
import { settleTestOutPlansStep } from "./steps/settle-test-out-plans-step";

const MAX_PASSES = 20;

/** The run each of these starts ends the row itself. */
const ENDS_ITS_ROW = new Set<OwedFollowUp["kind"]>([
  "answerResearchUpload",
  "gradeMockEssays",
  "prepareMockSupply",
  "rebuildGoalCurriculum",
  "removeFiles",
  "suggestProfileTools",
]);

export type FollowUpsInput = { userId: string };

export function getFollowUpsToken(userId: string): string {
  return `follow-ups:${userId}`;
}

function startSentenceOrders(lessonId: string) {
  return startOnce(
    sentenceOrdersWorkflow,
    [{ lessonId, wait: "soon" }],
    getSentenceOrdersToken(lessonId),
  );
}

function startMindMapRequest(learnerMapId: string) {
  return startOnce(
    mindMapRequestWorkflow,
    [{ learnerMapId }],
    getMindMapRequestToken(learnerMapId),
  );
}

async function startPlacementPreparation(
  followUp: Extract<OwedFollowUp, { kind: "preparePlacementItems" }>,
) {
  const { input, userId } = followUp;
  const ask = `placement-items:${input.goalId}:${followUp.id}:${followUp.revision}`;

  await startOnce(placementItemsWorkflow, [{ ...input, analytics: { distinctId: userId } }], ask);
}

async function startLessonContent(writing: LessonContentInput | null): Promise<void> {
  if (writing) {
    await startOnce(lessonContentWorkflow, [writing], getLessonContentHookToken(writing.lessonId));
  }
}

/** `start()` in a workflow is a step, so a replay never starts the same run twice. */
// oxlint-disable-next-line complexity -- One case per follow-up kind, so TypeScript makes a new kind start its workflow.
async function startFollowUp(followUp: OwedFollowUp): Promise<unknown> {
  const { userId } = followUp;

  switch (followUp.kind) {
    case "placeExamSkills":
      return placeExamSkills(followUp);
    case "settleSessionDay":
      return settleSessionDayStep({ ...followUp.input, userId });
    case "findRoleBrands":
      return startRoleBrands(followUp);
    case "expirePersonPage":
      return expirePersonPageStep({ userId });
    case "keepGooglePhoto":
      return keepGooglePhotoStep({ id: followUp.id, revision: followUp.revision, userId });
    case "settleTestOutPlans":
      return settleTestOutPlansStep({ ...followUp.input, userId });
    case "refreshPath":
      return layPlanOut({ ...followUp.input, userId });
    case "catchUpMockReplan":
      return retryPlanConflicts(catchUpMockReplanStep, { ...followUp.input, userId });
    case "settleMock":
      return settleHandedInMock(followUp);
    case "prepareMockSupply":
      return startMockSupply(followUp.input, { id: followUp.id, revision: followUp.revision });
    case "prepareGoal":
      return prepareGoal(followUp.input);
    case "prepareGoalLessons":
      await layPlanOut({ goalId: followUp.input.goalId, userId });

      return followUp.input.lessonsAskedAt === null
        ? start(sessionPreparationWorkflow, [{ ...followUp.input, userId }])
        : startOnce(
            sessionPreparationWorkflow,
            [{ ...followUp.input, userId }],
            getPreparationToken(followUp.input),
          );
    case "prepareLevelTestBank":
      await startLevelTestBank({
        analytics: { distinctId: userId, goalId: followUp.input.goalId },
        pair: followUp.input.pair,
        upgrade: true,
        wait: "learner",
      });

      return;
    case "replenishLevelTestChecks": {
      const batchId = `${followUp.id}:${followUp.revision}`;

      await startOnce(
        replenishLevelTestChecksWorkflow,
        [{ ...followUp.input, batchId, userId }],
        `replenish-level-test-checks:${batchId}`,
      );

      return;
    }
    case "rebuildGoalCurriculum": {
      const ask = getGoalRebuildAsk({ followUp, goalId: followUp.input.goalId });

      await startOnce(
        rebuildGoalCurriculumWorkflow,
        [{ ...followUp.input, followUp: { id: followUp.id, revision: followUp.revision } }],
        ask,
      );

      return;
    }
    case "preparePlacementItems":
      return startPlacementPreparation(followUp);
    case "draftCompanyLesson":
      return startDraftAsk(followUp.input.askId);
    case "readBrandDocument":
      return startDocumentReading(followUp);
    case "researchGoal":
      return startOrResumeResearch(followUp.input.goalId);

    case "writeSecondTake":
    case "writeLesson":
      return startLessonContent(await requestLessonWritingStep(followUp.input, userId));
    case "rewriteLessons":
      return startApprovedRewrites(followUp.input.batchId);
    case "writeSentenceOrders":
      return startSentenceOrders(followUp.input.lessonId);
    case "makeChapterMindMap": {
      const { chapterId, goalId, launch } = followUp.input;

      // Only a map's admission owes its launch, so an owed map without one asks first, and the
      // launch it owes starts on the next pass.
      await (launch
        ? startOnce(
            chapterMindMapWorkflow,
            [toChapterMindMapInput({ chapterId, launch })],
            getChapterMindMapToken(chapterId),
          )
        : requestOwedMindMapStep({ chapterId, goalId, userId }));

      return;
    }
    case "makeMindMap":
      return startMindMapRequest(followUp.input.learnerMapId);
    case "writeBrandCourse":
    case "readJobsPage":
    case "gradeMockEssays":
    case "askToCancelSecondStorePlus":
    case "checkFactSensitivity":
    case "classifyMistakeCause":
    case "drawTutorFigure":
    case "endWebPlusBesideStore":
    case "removeFiles":
    case "voiceContentFix":
    case "voiceWord":
      return startOnce(backgroundTaskWorkflow, [followUp], getBackgroundTaskToken(followUp));
    // These read the state as of when they run, and a run that's working may have read it before
    // this ask. So each ask (a row at a revision) gets one run of its own, which waits its turn.
    case "correctGivenQuestions":
    case "findMistakePattern":
    case "judgeGoalAudience":
    case "prepareContentFixMedia":
    case "rememberOnboarding":
    case "suggestProfileTools":
    case "updateLessonsShowing": {
      const ask = `${getBackgroundTaskToken(followUp)}:${followUp.id}:${followUp.revision}`;
      await startOnce(backgroundTaskWorkflow, [followUp], ask);
      return;
    }
    case "writeSpeakingPaper": {
      const { mockId } = followUp.input;
      const writing = { kind: "speakingPaper", mockId, userId } as const;
      await startOnce(callContentWorkflow, [writing], getCallWritingKey(writing));
      return;
    }
    case "repairExamGraphPlans": {
      const { examBlueprintId, fixId, removedSkillIds } = followUp.input;

      await startOnce(
        examNoticePlansWorkflow,
        [{ droppedSkillIds: removedSkillIds, examBlueprintId }],
        getExamGraphFixPlansToken(fixId),
      );

      return;
    }
    case "answerResearchUpload":
      return startResearchUploadAnswer({ answerId: followUp.input.answerId, userId });
    case "checkSpeechClip":
      return startSpeechClipChecks({
        analytics: { distinctId: userId, holdId: followUp.input.holdId },
        assetIds: [followUp.input.assetId],
      });

      return;
    case "teams":
      return startTeamsJob(followUp.input, `${followUp.id}:${followUp.revision}`);
    case "readUpload":
      return waitForMaterialReading({ kind: "sources", sourceIds: [followUp.input.sourceId] });
    case "checkUploadVisibility":
      return start(sourceVisibilityWorkflow, [{ ...followUp.input, ownerId: userId }]);
    default:
      followUp satisfies never;
  }
}

/** A row asked for again while its run started survives its end and starts on the next pass. */
async function runOwedWork(followUp: OwedFollowUp): Promise<void> {
  if (await waitsForCompany(followUp)) {
    return;
  }

  await startFollowUp(followUp);

  if (!ENDS_ITS_ROW.has(followUp.kind)) {
    await endFollowUpStep({ id: followUp.id, revision: followUp.revision });
  }
}

/** One that fails is reported and keeps its row for a later run, and the learner's others go on. */
async function runFollowUp(followUp: OwedFollowUp): Promise<void> {
  await settle(followUp.kind, [runOwedWork(followUp)]);
}

/**
 * A learner's mocks settle one at a time, oldest hand-in first, so each counts its answers after
 * the ones before it.
 */
async function settleMocksInOrder(followUps: OwedFollowUp[]): Promise<void> {
  for (const followUp of followUps) {
    // oxlint-disable-next-line no-await-in-loop -- Each mock settles after the one before it.
    await runFollowUp(followUp);
  }
}

async function runPass(
  userId: string,
  started: Pick<OwedFollowUp, "id" | "revision">[],
): Promise<number> {
  const followUps = await listFollowUpsStep(userId, started);
  const mocks = followUps.filter(({ kind }) => kind === "settleMock");
  const others = followUps.filter(({ kind }) => kind !== "settleMock");

  await Promise.all([
    ...others.map((followUp) => runFollowUp(followUp)),
    settleMocksInOrder(mocks),
  ]);

  started.push(...followUps.map(({ id, revision }) => ({ id, revision })));
  return followUps.length;
}

export async function followUpsWorkflow({ userId }: FollowUpsInput): Promise<void> {
  "use workflow";

  const startHook = createHook({ token: getFollowUpsToken(userId) });
  const started: Pick<OwedFollowUp, "id" | "revision">[] = [];

  await repeatUntil({
    done: (count) => count === 0,
    run: () => runPass(userId, started),
    times: MAX_PASSES,
  });

  // Releases the run's start token, so an ask arriving after this can start its successor.
  startHook.dispose();

  const remaining = await listFollowUpsStep(userId, started);

  if (remaining.length > 0) {
    await startOnce(followUpsWorkflow, [{ userId }], getFollowUpsToken(userId));
  }
}
