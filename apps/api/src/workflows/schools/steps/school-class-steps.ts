import {
  checkClass,
  readClassAsStudent,
  readClassAsTeacher,
  solveCheck,
} from "@zoonk/core/library/official-units/judge-class";
import { writePlan, writeQuestions } from "@zoonk/core/library/official-units/write-class";

export async function writePlanStep(input: Parameters<typeof writePlan>[0]) {
  "use step";
  return writePlan(input);
}

export async function writeQuestionsStep(input: Parameters<typeof writeQuestions>[0]) {
  "use step";
  return writeQuestions(input);
}

export async function checkClassStep(input: Parameters<typeof checkClass>[0]) {
  "use step";
  return checkClass(input);
}

export async function solveCheckStep(input: Parameters<typeof solveCheck>[0]) {
  "use step";
  return solveCheck(input);
}

export async function readClassAsTeacherStep(input: Parameters<typeof readClassAsTeacher>[0]) {
  "use step";
  return readClassAsTeacher(input);
}

export async function readClassAsStudentStep(input: Parameters<typeof readClassAsStudent>[0]) {
  "use step";
  return readClassAsStudent(input);
}
