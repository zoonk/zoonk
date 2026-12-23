import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type FirstStopPractice,
  type WriteFirstStopPracticeParams,
  writeFirstStopPractice,
} from "@zoonk/ai/tasks/brands/write-first-stop-practice";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { TEST_CASES } from "./test-cases";

const MIN_QUESTIONS = 3;

const checkPractice: TaskCodeChecks = ({ output }) => {
  const { questions, title } = JSON.parse(output) as FirstStopPractice;

  const checks = [
    {
      passed: questions.length >= MIN_QUESTIONS,
      problem: `Only ${questions.length} fair questions`,
    },
    { passed: title !== "", problem: "No title" },
  ];

  return {
    judgedOutput: output,
    passed: checks.filter((check) => check.passed).length,
    problems: checks.filter((check) => !check.passed).map((check) => check.problem),
    total: checks.length,
  };
};

const CRITERIA = [
  {
    expectations:
      "Answer each question using only the explanation. Notice a wrong key, two options that could be right, and one that needs a fact the explanation never gives.",
    id: "answerable",
    label: "Answerable from what they read",
  },
  PLAIN_LANGUAGE_CRITERION,
];

export const writeFirstStopPracticeTask: Task<WriteFirstStopPracticeParams, FirstStopPractice> = {
  codeChecks: checkPractice,
  criteria: CRITERIA,
  description: "Write four quick questions on the opening of someone's plan",
  generate: writeFirstStopPractice,
  id: "write-first-stop-practice",
  latencyBudget: { p50: 5, p95: 9 },
  name: "Practice for the wait",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "One person whose next lesson isn't written yet",
    reason: "A wrong key teaches the wrong thing about their own case",
    waits: "It's written while they read the opening",
  },
  testCases: TEST_CASES,
};
