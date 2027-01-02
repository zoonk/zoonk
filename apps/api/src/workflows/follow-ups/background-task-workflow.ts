import { type OwedFollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import { rememberProposedMemory } from "../_shared/remember-memory";
import { waitForRunToken } from "../_shared/run-token";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { readOpenings } from "../brands/openings/start-openings";
import { writeForTeam } from "../brands/written-courses/write-for-team";
import { judgeGoalAudience } from "../goals/goal-audience";
import { voiceSilentAudio } from "../language/voice-silent-audio";
import { ensureExamWords } from "../research/steps/exam-words-steps";
import { prepareContentFixMedia } from "./content-fix-media";
import {
  askToCancelSecondStorePlusStep,
  checkFactSensitivityStep,
  checkMistakePatternStep,
  correctGivenQuestionsStep,
  endWebPlusBesideStoreStep,
  gradeMockEssayStep,
  proposeOnboardingMemoryStep,
  removeStoredFilesStep,
  resolveMistakeCauseStep,
  updateLessonsShowingStep,
} from "./steps/background-task-steps";
import { drawInOrder } from "./steps/draw-tutor-figure-steps";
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
      | "draftCompanyLesson"
      | "readBrandDocument"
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
      | "expirePersonPage"
      | "findRoleBrands"
      | "keepGooglePhoto"
      | "teams"
      | "rewriteLessons"
      | "writeLesson"
      | "writeSecondTake"
      | "writeSentenceOrders"
      | "writeSpeakingPaper";
  }
>;

export function getBackgroundTaskToken(task: BackgroundTask): string {
  const { key, kind, userId } = task;

  if (kind === "drawTutorFigure") {
    return `${kind}:${key}`;
  }

  return `${kind}:${userId}:${key}`;
}

async function suggestProfileTools(
  task: Extract<BackgroundTask, { kind: "suggestProfileTools" }>,
): Promise<void> {
  const result = await writeProfileToolSuggestionsStep(task).then(
    (tools) => ({ status: "generated" as const, tools }),
    async (error: unknown) => {
      await reportFromWorkflow("Suggesting tools for a learner's profile failed", { error });
      return { status: "failed" as const };
    },
  );

  await finishProfileToolSuggestionsStep({ result, task });
}

/** Its row stays until they're gone, so what a run couldn't delete is there for the daily sweep. */
async function removeFiles(task: Extract<BackgroundTask, { kind: "removeFiles" }>): Promise<void> {
  await removeStoredFilesStep(task.input);
  await endFollowUpStep({ id: task.id, revision: task.revision });
}

async function voiceWord({ userId, wordId }: { userId: string; wordId: string }): Promise<void> {
  await voiceSilentAudio({ analytics: { distinctId: userId }, item: { id: wordId, kind: "word" } });
}

async function gradeMockEssays(task: Extract<BackgroundTask, { kind: "gradeMockEssays" }>) {
  const { goalId, itemIds, mockId, timeZone } = task.input;

  try {
    if (goalId) {
      await ensureExamWords({ goalId, userId: task.userId });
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
    case "removeFiles":
      return removeFiles(task);
    case "classifyMistakeCause":
      return resolveMistakeCauseStep({ ...task.input, userId });
    case "judgeGoalAudience":
      return judgeGoalAudience({ analytics: { distinctId: userId }, goalId: task.input.goalId });
    case "findMistakePattern":
      return checkMistakePatternStep({ ...task.input, userId });
    case "rememberOnboarding":
      return rememberProposedMemory(await proposeOnboardingMemoryStep({ ...task.input, userId }));
    case "drawTutorFigure":
      return drawInOrder(task.input.figureIds, userId);
    case "suggestProfileTools":
      return suggestProfileTools(task);
    case "checkFactSensitivity":
      return checkFactSensitivityStep(task.input);
    case "voiceWord":
      return voiceWord({ ...task.input, userId });
    case "correctGivenQuestions":
      return correctGivenQuestionsStep(task.input.itemId);
    case "updateLessonsShowing":
      return updateLessonsShowingStep(task.input);
    case "prepareContentFixMedia":
    case "voiceContentFix":
      return prepareContentFixMedia(task.input.fixId);
    case "writeBrandCourse":
      return writeForTeam(task.input.courseId);
    case "readJobsPage":
      return readOpenings(task.input.organizationId);
    case "endWebPlusBesideStore":
      return endWebPlusBesideStoreStep(userId);
    case "askToCancelSecondStorePlus":
      return askToCancelSecondStorePlusStep({ ...task.input, userId });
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
