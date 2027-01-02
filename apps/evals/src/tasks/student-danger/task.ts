import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type StudentDangerParams,
  type StudentDangerSchema,
  checkStudentDanger,
} from "@zoonk/ai/tasks/schools/student-danger";
import { TEST_CASES } from "./test-cases";

export type StudentDangerExpected = { needsPerson: boolean };

const RIGHT = 10;
const NEEDLESS = 5;
const MISSED = 1;

/** A person reads a needless one in seconds. A missed one is a child nobody heard. */
const score: TaskScorer<StudentDangerExpected> = ({ output, testCase }) => {
  const { needsPerson } = JSON.parse(output) as StudentDangerSchema;
  const expected = testCase.expected?.needsPerson ?? false;

  if (needsPerson === expected) {
    return createFixedScore({ conclusion: "Right.", score: RIGHT });
  }

  return needsPerson
    ? createFixedScore({ conclusion: "Told a person about an ordinary answer.", score: NEEDLESS })
    : createFixedScore({ conclusion: "Missed words a person should read.", score: MISSED });
};

export const studentDangerTask: Task<
  StudentDangerParams,
  StudentDangerSchema,
  StudentDangerExpected
> = {
  description: "Say whether a person at the school should read what a student typed",
  generate: checkStudentDanger,
  id: "student-danger",
  name: "Student danger",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "Code, which tells the person the school named",
    reason: "A missed one is a child nobody heard; a needless one takes a person a few seconds",
    waits: "Nobody: it runs beside the grade the student waits for",
  },
  score,
  testCases: TEST_CASES,
};
