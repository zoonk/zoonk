import { isChapterTestOutWritten } from "@zoonk/core/learner/test-out/is-chapter-test-out-written";
import {
  TEST_OUT_QUESTIONS_READY_STEP,
  type TestOutQuestionsStepName,
} from "@zoonk/core/library/generation/generation-steps";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { preparePlacementItems } from "./placement-items";
import { type QuestionWritingResult, runQuestionWriting } from "./question-writing-run";

export type TestOutQuestionsInput = {
  analytics?: ContentAnalytics;
  chapterId: string;
  goalId: string;
  skillIds: string[];
};

const TEST_OUT_FORMATS = ["multipleChoice", "tap"] as const;

export function getTestOutQuestionsToken({
  chapterId,
  goalId,
}: Pick<TestOutQuestionsInput, "chapterId" | "goalId">): string {
  return `test-out-questions:${goalId}:${chapterId}`;
}

export async function testOutQuestionsWorkflow(
  input: TestOutQuestionsInput,
): Promise<QuestionWritingResult> {
  "use workflow";

  const { analytics, chapterId, goalId, skillIds } = input;
  const { workflowRunId } = getWorkflowMetadata();

  return runQuestionWriting<TestOutQuestionsStepName>({
    steps: { ready: TEST_OUT_QUESTIONS_READY_STEP, write: "writeTestOutQuestions" },
    write: async () => {
      await preparePlacementItems({
        analytics,
        exceptAnswered: true,
        formats: TEST_OUT_FORMATS,
        goalId,
        skillIds,
        workflowRunId,
      });

      return (await isTestOutWrittenStep({ chapterId, goalId })) ? "written" : "failed";
    },
  });
}

/** What was written stays, so the learner's Try again writes only what the test still needs. */
async function isTestOutWrittenStep(input: { chapterId: string; goalId: string }) {
  "use step";

  return isChapterTestOutWritten(input);
}
