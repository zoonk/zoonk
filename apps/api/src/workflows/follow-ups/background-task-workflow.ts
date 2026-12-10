import { type OwedFollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import { getWorkflowMetadata, sleep } from "workflow";
import { rememberProposedMemory } from "../_shared/remember-memory";
import { waitForRunToken } from "../_shared/run-token";
import { judgeGoalAudience } from "../goals/goal-audience";
import { prepareGoalWarmUp } from "../goals/goal-warm-up";
import { offerSavedGoalAudienceStep } from "../goals/steps/goal-audience-steps";
import { voiceSilentAudio } from "../language/voice-silent-audio";
import { prepareContentFixMedia } from "./content-fix-media";
import {
  askToCancelSecondStorePlusStep,
  checkFactSensitivityStep,
  checkMistakePatternStep,
  claimDailyInsightStep,
  endWebPlusBesideStoreStep,
  proposeOnboardingMemoryStep,
  resolveMistakeCauseStep,
  saveDailyInsightStep,
  settleSessionDayStep,
  updateLessonsShowingStep,
  writeDailyInsightStep,
} from "./steps/background-task-steps";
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
      | "prepareMockSupply"
      | "prepareGoalLessons"
      | "placeExamSkills"
      | "preparePlacementItems"
      | "prepareLevelTestBank"
      | "prepareLevelTestOut"
      | "replenishLevelTestChecks"
      | "rebuildGoalCurriculum"
      | "repairExamGraphPlans"
      | "researchGoal"
      | "catchUpMockReplan"
      | "prepareSession"
      | "refreshPath"
      | "refreshPlanSuggestion"
      | "refreshStudyDay"
      | "settleSessionPlan"
      | "reviewAlphabetLesson"
      | "writeLesson"
      | "writeSecondTake"
      | "writeSentenceOrders"
      | "writeSpeakingPaper";
  }
>;

export function getBackgroundTaskToken(task: BackgroundTask): string {
  const { key, kind, userId } = task;
  const subject = kind === "checkDailyInsight" ? (task.input.setId ?? key) : key;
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

async function voiceWord({ userId, wordId }: { userId: string; wordId: string }): Promise<void> {
  await voiceSilentAudio({ analytics: { distinctId: userId }, item: { id: wordId, kind: "word" } });
}

async function runTask(task: BackgroundTask): Promise<void> {
  const { userId } = task;

  switch (task.kind) {
    case "classifyMistakeCause":
      return resolveMistakeCauseStep({ ...task.input, userId });
    case "judgeGoalAudience": {
      const { goalId, offerAt } = task.input;

      if (offerAt) {
        await sleep(new Date(offerAt));
        return offerSavedGoalAudienceStep(goalId);
      }

      return judgeGoalAudience({ analytics: { distinctId: userId }, goalId });
    }
    case "findMistakePattern":
      return checkMistakePatternStep({ ...task.input, userId });
    case "rememberOnboarding":
      return rememberProposedMemory(await proposeOnboardingMemoryStep({ ...task.input, userId }));
    case "suggestProfileTools":
      return suggestProfileTools(task);
    case "checkDailyInsight":
      return checkDailyInsight(task);
    case "checkFactSensitivity":
      return checkFactSensitivityStep(task.input);
    case "settleSessionDay":
      return settleSessionDayStep({ ...task.input, userId });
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
