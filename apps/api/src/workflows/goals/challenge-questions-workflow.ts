import {
  type ChallengeQuestionWrite,
  countWrittenQuestions,
} from "@zoonk/core/checkpoints/checkpoint-rules";
import {
  CHALLENGE_QUESTIONS_READY_STEP,
  type ChallengeQuestionsStepName,
} from "@zoonk/core/library/generation/generation-steps";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { writeClaimedQuestions } from "./claimed-question-writing";
import { type PlacementItemsWritten, preparePlacementItems } from "./placement-items";
import { type QuestionWritingResult, runQuestionWriting } from "./question-writing-run";

export type ChallengeQuestionsInput = {
  analytics?: ContentAnalytics;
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

  const { analytics, goalId, later, quickFormat, writes } = input;
  const { workflowRunId } = getWorkflowMetadata();

  return runQuestionWriting<ChallengeQuestionsStepName>({
    steps: { ready: CHALLENGE_QUESTIONS_READY_STEP, write: "writeChallengeQuestions" },
    write: async () => {
      const delivered = await writeClaimedQuestions({
        analytics,
        goalId,
        questions: countWrittenQuestions(writes),
        runId: workflowRunId,
        write: async (paid) => {
          const results = await Promise.all(
            writes.map((write) =>
              preparePlacementItems({
                analytics: paid,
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
          return written > 0 || failed === 0;
        },
      });

      return delivered ? "written" : "failed";
    },
  });
}
