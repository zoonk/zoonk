import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type ReadAsStudentParams,
  type StudentReading,
  readAsStudent,
} from "@zoonk/ai/tasks/schools/read-as-student";
import { type StudentExpected, TEST_CASES } from "./test-cases";

const checkReading: TaskCodeChecks<StudentExpected> = ({ output, testCase }) => {
  const { problems } = JSON.parse(output) as StudentReading;
  const { stopsAt = [] } = testCase.expected ?? {};
  const { pieces } = testCase.userInput as ReadAsStudentParams;
  const stopped = new Set(problems.filter(({ stops }) => stops).map(({ where }) => where));

  const checks = pieces.map((_, index) => {
    const piece = index + 1;
    const planted = stopsAt.includes(piece);

    return {
      passed: stopped.has(piece) === planted,
      problem: planted
        ? `Reads past piece ${piece}, which stops a student`
        : `Stops at piece ${piece}, which reads well`,
    };
  });

  const failed = checks.filter(({ passed }) => !passed);

  return {
    judgedOutput: output,
    passed: checks.length - failed.length,
    problems: failed.map(({ problem }) => problem),
    total: checks.length,
  };
};

export const readAsStudentTask: Task<ReadAsStudentParams, StudentReading, StudentExpected> = {
  codeChecks: checkReading,
  description: "Read a lesson or a class as a student of its age, and say where they'd stop",
  generate: readAsStudent,
  id: "read-as-student",
  name: "Read as a student",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "The writer fixes what it finds",
    reason: "What it reads past reaches every student, and a false alarm pays for a fix",
    waits: "Nobody: units are written ahead of the class",
  },
  testCases: TEST_CASES,
};
