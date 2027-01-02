import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { type ExamPayEvalInput, type ExamPayEvalOutput, generateExamPay } from "./generate";
import { TEST_CASES } from "./test-cases";

/** Each job's pay in the order of the input, such as "22921.71 BRL month"; null when the notice doesn't say. */
export type ExamPayExpected = (string | null)[];

const WRONG_PAY = 2;
const MISSED_PAY = 7;

const scoreExamPay: TaskScorer<ExamPayExpected> = ({ output, testCase }) => {
  const entries = JSON.parse(output) as ExamPayEvalOutput;

  const results = entries.map(({ found, job, kept }, index) => ({
    expected: testCase.expected?.[index] ?? null,
    found,
    job,
    shown: kept && `${kept.amount} ${kept.currency} ${kept.per}`,
  }));

  const wrong = results.filter(({ expected, shown }) => shown !== null && shown !== expected);
  const missed = results.filter(({ expected, shown }) => shown === null && expected !== null);

  const conclusion = [
    ...wrong.map(({ expected, job, shown }) => `${job}: shows ${shown}, not ${expected}`),
    ...missed.map(({ expected, found, job }) => `${job}: missed ${expected} (found ${found})`),
  ].join(". ");

  if (wrong.length > 0) {
    return createFixedScore({ conclusion, score: WRONG_PAY });
  }

  return missed.length > 0
    ? createFixedScore({ conclusion, score: MISSED_PAY })
    : createFixedScore({ conclusion: "None", score: 10 });
};

export const findExamPayTask: Task<ExamPayEvalInput, ExamPayEvalOutput, ExamPayExpected> = {
  description:
    "Copy what each of an exam's jobs pays someone who starts in it from the exam's notice, or say nothing when it doesn't state it",
  generate: generateExamPay,
  id: "find-exam-pay",
  name: "Find exam pay",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Anyone who opens the exam's page, with no one checking it before",
    reason:
      "A wrong amount makes someone study for months for pay the job doesn't have, while a missing one only leaves the page without it",
    waits: "Nobody: the daily check looks it up",
  },
  score: scoreExamPay,
  testCases: TEST_CASES,
};
