import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { findSharedName } from "@zoonk/core/library/exams/notice-jobs";
import { normalizeString } from "@zoonk/utils/string";
import { type ExamRolesEvalInput, type ExamRolesEvalOutput, generateExamRoles } from "./generate";
import { TEST_CASES } from "./test-cases";

export type ExamRolesExpected = {
  /** The names it can have, by part; every role found has one. Null when the notice doesn't have it, or nobody asked for one. */
  asked: string[] | null;
  /** Roles that are all the one asked for, such as a job's specialties, by part of their names. */
  every?: string[];
  /** The notice's only job, whose name its reading takes; null when it has several, or fills none. */
  job?: string[] | null;
  /** Words no role's name has: a role only another organization in the notice has, or a label that isn't part of a name. */
  leavesOut?: string[];
  /** Roles the exam has, by part of their names. */
  lists?: string[];
  /** Whether the exam fills no job, so nothing is listed when nobody asked for a role. */
  listsNone?: boolean;
};

const WRONG_ROLE = 6;
const WRONG_LIST = 8;

function isNamed({ name, words }: { name: string; words: string }): boolean {
  return normalizeString(name).includes(normalizeString(words));
}

function findRoleProblem({ asked, expected }: { asked: string[]; expected: string[] | null }) {
  if (expected === null) {
    return asked.length > 0 && `Took ${asked.join("; ")} for a role the notice doesn't have`;
  }

  if (asked.length === 0) {
    return `Missed ${expected.join(" or ")}`;
  }

  const others = asked.filter((name) => !expected.some((words) => isNamed({ name, words })));
  return others.length > 0 && `Took ${others.join("; ")} for ${expected.join(" or ")}`;
}

function findJobProblem({ job, roles }: Pick<ExamRolesExpected, "job"> & { roles: string[] }) {
  const shared = findSharedName(roles);

  if (job === undefined || (job === null && shared === null)) {
    return null;
  }

  return shared && job?.some((words) => normalizeString(words) === normalizeString(shared))
    ? null
    : `Names the notice's job ${shared ?? "nothing"}, not ${job?.join(" or ") ?? "several"}`;
}

const scoreExamRoles: TaskScorer<ExamRolesExpected> = ({ output, testCase }) => {
  const { asked, roles } = JSON.parse(output) as ExamRolesEvalOutput;
  const { expected } = testCase;

  if (!expected) {
    return createFixedScore({ conclusion: "No output", score: WRONG_ROLE });
  }

  const wrongRole = findRoleProblem({ asked, expected: expected.asked });

  if (wrongRole) {
    return createFixedScore({ conclusion: wrongRole, score: WRONG_ROLE });
  }

  const leftOut = (expected.every ?? []).filter(
    (words) => !asked.some((name) => isNamed({ name, words })),
  );

  const has = (words: string) => roles.some((name) => isNamed({ name, words }));
  const missing = (expected.lists ?? []).filter((words) => !has(words));
  const added = (expected.leavesOut ?? []).filter((words) => has(words));

  const problems = [
    leftOut.length > 0 && `Left out ${leftOut.join("; ")}`,
    missing.length > 0 && `Doesn't list ${missing.join("; ")}`,
    added.length > 0 && `Has ${added.join("; ")} in a name`,
    expected.listsNone && roles.length > 0 && `Lists ${roles.join("; ")} for an exam with no jobs`,
    findJobProblem({ job: expected.job, roles }),
  ].filter(Boolean);

  return createFixedScore({
    conclusion: problems.join(". ") || "None",
    score: problems.length > 0 ? WRONG_LIST : 10,
  });
};

export const findExamRolesTask: Task<ExamRolesEvalInput, ExamRolesEvalOutput, ExamRolesExpected> = {
  description:
    "List the roles an exam's notice has (jobs, phases, papers) and find the learner's among them, or say the notice doesn't have it",
  generate: generateExamRoles,
  id: "find-exam-roles",
  name: "Find exam roles",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads:
      "Code reads the notice unless the role is missing, which the task's confirming model checks first",
    reason:
      "A role taken for another teaches every learner of it the wrong subjects, and a role missed leaves them without the official notice",
    waits: "A learner waits for the notice's reading, which it comes before",
  },
  score: scoreExamRoles,
  testCases: TEST_CASES,
};
