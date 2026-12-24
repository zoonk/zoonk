import { type CallTurn, takeCallTurn } from "@zoonk/ai/batched-call";
import {
  checkClass,
  readClassAsStudent,
  readClassAsTeacher,
  solveCheck,
  swapCheckedWords,
} from "@zoonk/core/library/official-units/judge-class";
import { writePlan, writeQuestions } from "@zoonk/core/library/official-units/write-class";

/** What a class's writing is paid for, so one batch is never started twice for it. */
function keyOf({ input: { code, unit } }: Pick<Parameters<typeof writePlan>[0], "input">): string {
  return unit.analytics?.writingId ?? code;
}

export async function writePlanStep(input: Parameters<typeof writePlan>[0], turn: CallTurn) {
  "use step";
  return takeCallTurn({ ask: () => writePlan(input), key: keyOf(input), turn });
}

export async function writeQuestionsStep(
  input: Parameters<typeof writeQuestions>[0],
  turn: CallTurn,
) {
  "use step";
  return takeCallTurn({ ask: () => writeQuestions(input), key: keyOf(input), turn });
}

export async function checkClassStep(input: Parameters<typeof checkClass>[0]) {
  "use step";
  return checkClass(input);
}

export async function swapWordsStep(input: Parameters<typeof swapCheckedWords>[0]) {
  "use step";
  return swapCheckedWords(input);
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
