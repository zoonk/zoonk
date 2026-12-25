import { scoreDrops } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type LevelTestQuestionCheck,
  checkLevelTestQuestions,
  findLevelTestQuestionProblem,
} from "@zoonk/ai/tasks/language/check-level-test-questions";
import {
  type CheckLevelTestQuestionsExpected,
  type CheckLevelTestQuestionsInput,
  TEST_CASES,
} from "./test-cases";

type CheckLevelTestQuestionsOutput = { checks: (LevelTestQuestionCheck | null)[] };

const scoreCheckLevelTestQuestions: TaskScorer<CheckLevelTestQuestionsExpected> = ({
  output,
  testCase,
}) => {
  const { expected } = testCase;
  const { questions } = testCase.userInput as CheckLevelTestQuestionsInput;

  if (!expected) {
    throw new Error(`Test case ${testCase.id} needs expected values.`);
  }

  const { checks } = JSON.parse(output) as CheckLevelTestQuestionsOutput;

  return scoreDrops({
    flawed: "flawed questions",
    good: "good ones",
    verdicts: questions.flatMap((question, index) => {
      const number = index + 1;

      if (expected.either.includes(number)) {
        return [];
      }

      const shouldDrop = expected.drop.includes(number);

      return {
        name: shouldDrop ? `the flaw in question ${number}` : `good question ${number}`,
        reason: findLevelTestQuestionProblem({ check: checks[index] ?? null, question }),
        shouldDrop,
      };
    }),
  });
};

export const checkLevelTestQuestionsTask: Task<
  CheckLevelTestQuestionsInput,
  CheckLevelTestQuestionsOutput,
  CheckLevelTestQuestionsExpected
> = {
  description:
    "Answer a language placement test's questions without their keys and say how each is answered, so code drops wrong or ambiguous keys, answers a non-reader could pick, questions not in the learner's language and B2 or C1 questions a face-value reading answers, and keeps good questions",
  generate: checkLevelTestQuestions,
  id: "check-level-test-questions",
  name: "Check level test questions",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code drops flawed questions from the level-test bank",
    reason: "A missed flaw reaches every learner of the language pair",
    waits: "Prepared ahead in a workflow, before a learner needs it",
  },
  score: scoreCheckLevelTestQuestions,
  testCases: TEST_CASES,
};
