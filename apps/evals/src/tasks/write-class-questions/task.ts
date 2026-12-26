import { type Task, type TaskCodeChecks } from "@/lib/types";
import { findLateParts, findQuestionsProblems } from "@zoonk/ai/tasks/schools/school-class-checks";
import { type ClassQuestions } from "@zoonk/ai/tasks/schools/school-class-schema";
import {
  type WriteClassQuestionsParams,
  writeClassQuestions,
} from "@zoonk/ai/tasks/schools/write-class-questions";
import { FITS_STUDENTS_CRITERION, TEACHES_ITEM_CRITERION } from "../_fixtures/school-criteria";
import { type QuestionsExpected, TEST_CASES } from "./test-cases";

const checkQuestions: TaskCodeChecks<QuestionsExpected> = ({ output, testCase }) => {
  const questions = JSON.parse(output) as ClassQuestions;
  const { parts, stage } = testCase.userInput as WriteClassQuestionsParams;
  const text = output.toLowerCase();
  const problems = findQuestionsProblems({ partCount: parts.length, questions, stage });

  const checks = [
    { passed: problems.length === 0, problem: problems.map(({ problem }) => problem).join(" ") },
    { passed: findLateParts(questions).length === 0, problem: findLateParts(questions).join(" ") },
    ...(testCase.expected?.absent ?? []).map((words) => ({
      passed: !text.includes(words),
      problem: `Holds "${words}"`,
    })),
  ];

  const failed = checks.filter(({ passed }) => !passed);

  return {
    judgedOutput: output,
    passed: checks.length - failed.length,
    problems: failed.map(({ problem }) => problem),
    total: checks.length,
  };
};

export const writeClassQuestionsTask: Task<
  WriteClassQuestionsParams,
  ClassQuestions,
  QuestionsExpected
> = {
  codeChecks: checkQuestions,
  criteria: [
    {
      expectations:
        "Solve every question and exercise from what a student sees, then compare with the key. Notice a wrong key, two right answers, a drawing that doesn't match its numbers, and a wrong answer that tells the teacher nothing.",
      id: "rightKeys",
      label: "Right, and tells the teacher something",
    },
    TEACHES_ITEM_CRITERION,
    FITS_STUDENTS_CRITERION,
  ],
  description: "Write a class's quick check and its worksheet with the key",
  generate: writeClassQuestions,
  id: "write-class-questions",
  name: "Write a class's questions",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Students answer them in class and on paper; the teacher reads the key",
    reason: "A wrong key reaches every class that uses it",
    waits: "Nobody: units are written ahead of the class",
  },
  requiresAnswerKeyCheck: true,
  testCases: TEST_CASES,
};
