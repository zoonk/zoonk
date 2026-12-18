import { type OwedFollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import { getWorkflowMetadata } from "workflow";
import { rememberProposedMemory } from "../_shared/remember-memory";
import { waitForRunToken } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { judgeGoalAudience } from "../goals/goal-audience";
import { prepareGoalWarmUp } from "../goals/goal-warm-up";
import { voiceSilentAudio } from "../language/voice-silent-audio";
import { preparePresentations } from "../lessons/lesson-presentation-workflow";
import { ensureGoalExamWordsStep } from "../research/steps/exam-words-steps";
import { prepareContentFixMedia } from "./content-fix-media";
import {
  askToCancelSecondStorePlusStep,
  checkFactSensitivityStep,
  checkMistakePatternStep,
  claimDailyInsightStep,
  endWebPlusBesideStoreStep,
  gradeMockEssayStep,
  proposeOnboardingMemoryStep,
  resolveMistakeCauseStep,
  saveDailyInsightStep,
  updateLessonsShowingStep,
  writeDailyInsightStep,
} from "./steps/background-task-steps";
import { finishGoalLensStep, writeGoalLensStep } from "./steps/compile-goal-lens-steps";
import { drawTutorFigureStep, finishTutorFigureStep } from "./steps/draw-tutor-figure-steps";
import { endFollowUpStep } from "./steps/follow-up-steps";
import {
  finishProfileToolSuggestionsStep,
  writeProfileToolSuggestionsStep,
} from "./steps/suggest-profile-tools-steps";

export type BackgroundTask = Exclude<
  OwedFollowUp,
  {
    kind:
      | "answerResearchUpload"
      | "checkSpeechClip"
      | "checkUploadVisibility"
      | "readUpload"
      | "makeChapterMindMap"
      | "makeMindMap"
      | "prepareMockSupply"
      | "prepareGoal"
      | "prepareGoalLessons"
      | "placeExamSkills"
      | "preparePlacementItems"
      | "prepareLevelTestBank"
      | "replenishLevelTestChecks"
      | "rebuildGoalCurriculum"
      | "repairExamGraphPlans"
      | "researchGoal"
      | "catchUpMockReplan"
      | "refreshPath"
      | "settleMock"
      | "settleSessionDay"
      | "settleTestOutPlans"
      | "reviewAlphabetLesson"
      | "writeLesson"
      | "writeSecondTake"
      | "writeSentenceOrders"
      | "writeSpeakingPaper";
  }
>;

export function getBackgroundTaskToken(task: BackgroundTask): string {
  const { key, kind, userId } = task;
  const subject = kind === "checkDailyInsight" ? (task.input.itemId ?? key) : key;
  return `${kind}:${userId}:${subject}`;
}

type InsightTask = Extract<BackgroundTask, { kind: "checkDailyInsight" }>;

/** Claim, write and save are separate steps, so a retried save never asks the model again. */
async function checkDailyInsight({ input, userId }: InsightTask): Promise<void> {
  const claim = await claimDailyInsightStep({ ...input, userId });

  if (!claim) {
    return;
  }

  const { endedAt, timeZone } = input;
  const written = await writeDailyInsightStep({ claim, endedAt, timeZone, userId });

  await saveDailyInsightStep({ claim, userId, written });
}

async function suggestProfileTools(
  task: Extract<BackgroundTask, { kind: "suggestProfileTools" }>,
): Promise<void> {
  const result = await writeProfileToolSuggestionsStep(task).then(
    (tools) => ({ status: "generated" as const, tools }),
    () => ({ status: "failed" as const }),
  );

  await finishProfileToolSuggestionsStep({ result, task });
}

async function compileGoalLens(task: Extract<BackgroundTask, { kind: "compileGoalLens" }>) {
  const result = await writeGoalLensStep(task).then(
    (lens) => ({ lens, status: "compiled" as const }),
    () => ({ status: "failed" as const }),
  );

  await finishGoalLensStep({ result, task });

  if (
    result.status === "compiled" &&
    result.lens?.entries.some((entry) => entry.facet !== "order")
  ) {
    await settle("buddyPresentation", [preparePresentations({ goalId: task.input.goalId })]);
  }
}

/**
 * One model call per step: a figure the validator rejects gets one more try with what it found,
 * and the save is its own step, so a retried save never asks the model again.
 */
async function drawTutorFigure(task: Extract<BackgroundTask, { kind: "drawTutorFigure" }>) {
  const { figureId } = task.input;
  const failed = { status: "failed" as const };

  const first = await drawTutorFigureStep({ figureId }).then(
    (drawn) => drawn,
    () => failed,
  );

  const result =
    first.status === "invalid"
      ? await drawTutorFigureStep({ earlier: first, figureId }).then(
          (drawn) => drawn,
          () => failed,
        )
      : first;

  await finishTutorFigureStep({ figureId, result });
}

async function voiceWord({ userId, wordId }: { userId: string; wordId: string }): Promise<void> {
  await voiceSilentAudio({ analytics: { distinctId: userId }, item: { id: wordId, kind: "word" } });
}

async function gradeMockEssays(task: Extract<BackgroundTask, { kind: "gradeMockEssays" }>) {
  const { goalId, itemIds, mockId, timeZone } = task.input;

  try {
    if (goalId) {
      await ensureGoalExamWordsStep(goalId, task.userId);
    }

    // oxlint-disable-next-line zoonk/no-silent-catch -- Wait for every grade before offering retry, then rethrow the first failure.
    const results = await Promise.allSettled(
      itemIds.map((itemId) =>
        gradeMockEssayStep({ itemId, mockId, timeZone, userId: task.userId }),
      ),
    );

    const failed = results.find((result) => result.status === "rejected");

    if (failed) {
      throw failed.reason;
    }
  } finally {
    await endFollowUpStep({ id: task.id, revision: task.revision });
  }
}

async function runTask(task: BackgroundTask): Promise<void> {
  const { userId } = task;

  switch (task.kind) {
    case "gradeMockEssays":
      return gradeMockEssays(task);
    case "classifyMistakeCause":
      return resolveMistakeCauseStep({ ...task.input, userId });
    case "judgeGoalAudience":
      return judgeGoalAudience({ analytics: { distinctId: userId }, goalId: task.input.goalId });
    case "findMistakePattern":
      return checkMistakePatternStep({ ...task.input, userId });
    case "rememberOnboarding":
      return rememberProposedMemory(await proposeOnboardingMemoryStep({ ...task.input, userId }));
    case "suggestProfileTools":
      return suggestProfileTools(task);
    case "compileGoalLens":
      return compileGoalLens(task);
    case "drawTutorFigure":
      return drawTutorFigure(task);
    case "checkDailyInsight":
      return checkDailyInsight(task);
    case "checkFactSensitivity":
      return checkFactSensitivityStep(task.input);
    case "voiceWord":
      return voiceWord({ ...task.input, userId });
    case "updateLessonsShowing":
      return updateLessonsShowingStep(task.input);
    case "prepareContentFixMedia":
    case "voiceContentFix":
      return prepareContentFixMedia(task.input.fixId);
    case "endWebPlusBesideStore":
      return endWebPlusBesideStoreStep(userId);
    case "askToCancelSecondStorePlus":
      return askToCancelSecondStorePlusStep({ ...task.input, userId });
    case "prepareGoalWarmUp":
      return prepareGoalWarmUp({
        ...task.input,
        workflowRunId: getWorkflowMetadata().workflowRunId,
      });
    default:
      return task satisfies never;
  }
}

/** One model call per step. A run started holding its token goes at once; any other waits its turn. */
export async function backgroundTaskWorkflow(task: BackgroundTask): Promise<void> {
  "use workflow";

  await waitForRunToken(getBackgroundTaskToken(task));
  await runTask(task);
}
