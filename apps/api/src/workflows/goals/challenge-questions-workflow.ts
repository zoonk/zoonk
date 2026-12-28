import { type ChallengeQuestionWrite } from "@zoonk/core/checkpoints/checkpoint-rules";
import { type QuestionWritingClaim } from "@zoonk/core/entitlements/question-writing";
import {
  CHALLENGE_QUESTIONS_READY_STEP,
  type ChallengeQuestionsStepName,
} from "@zoonk/core/library/generation/generation-steps";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { settleQuestionWritingStep } from "../_shared/settle-question-writing-step";
import { settleHoldStep } from "../brands/steps/hold-steps";
import { type PlacementItemsWritten, preparePlacementItems } from "./placement-items";
import { type QuestionWritingResult, runQuestionWriting } from "./question-writing-run";

export type ChallengeQuestionsInput = {
  analytics?: ContentAnalytics;
  claim?: QuestionWritingClaim;
  goalId: string;
  key: string;
  later: boolean;
  quickFormat: "multipleChoice" | "trueFalse";
  writes: ChallengeQuestionWrite[];
};

function sumWritten(results: readonly PlacementItemsWritten[]): PlacementItemsWritten {
  return results.reduce(
    (total, result) => ({
      failed: total.failed + result.failed,
      written: total.written + result.written,
    }),
    { failed: 0, written: 0 },
  );
}

export function getChallengeQuestionsToken({ key }: Pick<ChallengeQuestionsInput, "key">): string {
  return `challenge-questions:${key}`;
}

export async function challengeQuestionsWorkflow(
  input: ChallengeQuestionsInput,
): Promise<QuestionWritingResult> {
  "use workflow";

  const { analytics, claim, goalId, later, quickFormat, writes } = input;
  const { workflowRunId } = getWorkflowMetadata();
  // A run that breaks may have stored some, so only one that says it wrote none returns its use.
  const outcome = { written: true };

  try {
    return await runQuestionWriting<ChallengeQuestionsStepName>({
      steps: { ready: CHALLENGE_QUESTIONS_READY_STEP, write: "writeChallengeQuestions" },
      write: async () => {
        const results = await Promise.all(
          writes.map((write) =>
            preparePlacementItems({
              analytics,
              formats: [quickFormat],
              goalId,
              later,
              quickCount: write.questionsPerSkill,
              quickNeeded: write.target,
              review: true,
              skillIds: write.skillIds,
              workflowRunId,
            }),
          ),
        );

        const { failed, written } = sumWritten(results);
        outcome.written = written > 0;

        return written === 0 && failed > 0 ? "failed" : "written";
      },
    });
  } finally {
    await Promise.all([
      claim ? settleQuestionWritingStep({ ...claim, ...outcome }) : null,
      analytics?.holdId ? settleHoldStep(analytics.holdId) : null,
    ]);
  }
}
