import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type WriteTestQuestionParams,
  type WrittenTestQuestion,
  writeTestQuestion,
} from "@zoonk/ai/tasks/schools/write-test-question";
import { FITS_STUDENTS_CRITERION } from "../_fixtures/school-criteria";
import { type QuestionExpected, TEST_CASES } from "./test-cases";

const OPTIONS = 4;

const checkQuestion: TaskCodeChecks<QuestionExpected> = ({ output, testCase }) => {
  const { options } = JSON.parse(output) as WrittenTestQuestion;
  const text = output.toLowerCase();
  const texts = new Set(options.map((option) => option.text.trim().toLowerCase()));

  const checks = [
    { passed: texts.size === OPTIONS, problem: "It doesn't have four different answers" },
    {
      passed: options.filter(({ isRight }) => isRight).length === 1,
      problem: "It doesn't have exactly one right answer",
    },
    {
      passed: options.every(({ isRight, mistake }) => isRight === (mistake === null)),
      problem: "A wrong answer doesn't say its mistake, or the right one says one",
    },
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

export const writeTestQuestionTask: Task<
  WriteTestQuestionParams,
  WrittenTestQuestion,
  QuestionExpected
> = {
  codeChecks: checkQuestion,
  criteria: [
    {
      expectations:
        "Solve the question from what a student sees, then compare with the marked answer. Notice a wrong key, a second right answer, a missing number and a wrong answer no student would pick.",
      id: "rightKey",
      label: "One right answer, and wrong ones that say something",
    },
    {
      expectations:
        "Read SKILL and ALREADY_ASKED. Notice a question that asks for another skill, for something easier than it, or for what the test already asks with other numbers.",
      id: "asksSkill",
      label: "Asks the skill, in a new way",
    },
    FITS_STUDENTS_CRITERION,
  ],
  description: "Write one question for a teacher's test, for them to take or leave",
  generate: writeTestQuestion,
  id: "write-test-question",
  name: "Write a test question",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "The teacher reads it, then every student of the class answers it",
    reason: "A wrong key costs a class a point",
    waits: "The teacher, on the test they're making",
  },
  requiresAnswerKeyCheck: true,
  testCases: TEST_CASES,
};
