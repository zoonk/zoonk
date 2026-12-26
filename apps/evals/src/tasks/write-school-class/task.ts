import { type Task, type TaskCodeChecks } from "@/lib/types";
import { findClassProblems } from "@zoonk/ai/tasks/schools/school-class-checks";
import { type SchoolClass } from "@zoonk/ai/tasks/schools/school-class-schema";
import {
  type WriteSchoolClassParams,
  writeSchoolClass,
} from "@zoonk/ai/tasks/schools/write-school-class";
import { FITS_STUDENTS_CRITERION, TEACHES_ITEM_CRITERION } from "../_fixtures/school-criteria";
import { type ClassExpected, TEST_CASES } from "./test-cases";

/** About a page beside the activity's own. */
const PLAN_CHARACTERS = 4200;

const checkPlan: TaskCodeChecks<ClassExpected> = ({ output, testCase }) => {
  const plan = JSON.parse(output) as SchoolClass;
  const { minutes } = testCase.userInput as WriteSchoolClassParams;
  const text = output.toLowerCase();
  const { activity: _activity, ...page } = plan;
  const characters = JSON.stringify(page).length;

  const checks = [
    {
      passed: findClassProblems({ minutes, plan }).length === 0,
      problem: findClassProblems({ minutes, plan })
        .map(({ problem }) => problem)
        .join(" "),
    },
    {
      passed: characters <= PLAN_CHARACTERS,
      problem: `The plan has ${characters} characters, more than a page`,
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

export const writeSchoolClassTask: Task<WriteSchoolClassParams, SchoolClass, ClassExpected> = {
  codeChecks: checkPlan,
  criteria: [
    {
      expectations:
        "Give the class in your head to 32 students with a chalkboard, minute by minute. Notice a step you'd have to guess, material that doesn't add up, a drawing or a fold that doesn't come out, an activity that would run the same without the idea, and a mistake no student makes. Would a tired teacher read it in two minutes and use it tomorrow?",
      id: "worksInRoom",
      label: "Works in a real room",
    },
    TEACHES_ITEM_CRITERION,
    FITS_STUDENTS_CRITERION,
  ],
  description:
    "Write the class a teacher gives tomorrow for one official item, with an activity that needs no screen",
  generate: writeSchoolClass,
  id: "write-school-class",
  name: "Write a class",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A teacher, the night before",
    reason: "Every school that teaches the item gives this class",
    waits: "Nobody: units are written ahead of the class",
  },
  testCases: TEST_CASES,
};
