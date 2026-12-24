import { type CallTurn } from "@zoonk/ai/batched-call";
import {
  checkClass,
  readClassAsStudent,
  readClassAsTeacher,
  solveCheck,
  swapCheckedWords,
} from "@zoonk/core/library/official-units/judge-class";
import { writePlan, writeQuestions } from "@zoonk/core/library/official-units/write-class";
import { type KeptAt } from "@zoonk/core/library/official-units/writing-rows";
import { payOnce, payTurnOnce } from "./pay-once";

/** What a class's writing is paid for, so one batch is never started twice for it. */
function keyOf({ input: { code, unit } }: Pick<Parameters<typeof writePlan>[0], "input">): string {
  return unit.analytics?.writingId ?? code;
}

export async function writePlanStep(
  input: Parameters<typeof writePlan>[0],
  { at, turn }: { at: KeptAt | null; turn: CallTurn },
) {
  "use step";
  return payTurnOnce(at, { ask: () => writePlan(input), key: keyOf(input), turn });
}

export async function writeQuestionsStep(
  input: Parameters<typeof writeQuestions>[0],
  { at, turn }: { at: KeptAt | null; turn: CallTurn },
) {
  "use step";
  return payTurnOnce(at, { ask: () => writeQuestions(input), key: keyOf(input), turn });
}

export async function checkClassStep(input: Parameters<typeof checkClass>[0]) {
  "use step";
  return checkClass(input);
}

export async function swapWordsStep(input: Parameters<typeof swapCheckedWords>[0]) {
  "use step";
  return swapCheckedWords(input);
}

export async function solveCheckStep(input: Parameters<typeof solveCheck>[0], at: KeptAt | null) {
  "use step";
  return payOnce(at, () => solveCheck(input));
}

export async function readClassAsTeacherStep(
  input: Parameters<typeof readClassAsTeacher>[0],
  at: KeptAt | null,
) {
  "use step";
  return payOnce(at, () => readClassAsTeacher(input));
}

export async function readClassAsStudentStep(
  input: Parameters<typeof readClassAsStudent>[0],
  at: KeptAt | null,
) {
  "use step";
  return payOnce(at, () => readClassAsStudent(input));
}
