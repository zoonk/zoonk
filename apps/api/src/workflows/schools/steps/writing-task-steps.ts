import { type CallTurn } from "@zoonk/ai/batched-call";
import { revalidateCourseContent } from "@zoonk/core/cache/revalidate-course-content";
import {
  checkTask,
  readTaskAsStudent,
  readTaskAsTeacher,
  swapTaskWords,
  writeTask,
} from "@zoonk/core/library/official-units/make-writing-task";
import { type KeptAt } from "@zoonk/core/library/official-units/writing-rows";
import { storeWritingTask } from "@zoonk/core/schools/library/store-writing-task";
import { payOnce, payTurnOnce } from "./pay-once";

export async function writeTaskStep(
  input: Parameters<typeof writeTask>[0],
  { at, turn }: { at: KeptAt | null; turn: CallTurn },
) {
  "use step";
  const { analytics, items } = input.input.unit;
  // Who it's paid for, so one batch is never started twice for it.
  const key = analytics?.writingId ?? items.map(({ code }) => code).join(" ");
  return payTurnOnce(at, { ask: () => writeTask(input), key, turn });
}

export async function checkTaskStep(input: Parameters<typeof checkTask>[0]) {
  "use step";
  return checkTask(input);
}

export async function swapTaskWordsStep(input: Parameters<typeof swapTaskWords>[0]) {
  "use step";
  return swapTaskWords(input);
}

export async function readTaskAsTeacherStep(
  input: Parameters<typeof readTaskAsTeacher>[0],
  at: KeptAt | null,
) {
  "use step";
  return payOnce(at, () => readTaskAsTeacher(input));
}

export async function readTaskAsStudentStep(
  input: Parameters<typeof readTaskAsStudent>[0],
  at: KeptAt | null,
) {
  "use step";
  return payOnce(at, () => readTaskAsStudent(input));
}

/** Schools see it from here on. Saving the same one twice saves it once. */
export async function storeWritingTaskStep(
  written: Parameters<typeof storeWritingTask>[0],
): Promise<void> {
  "use step";
  const { tags } = await storeWritingTask(written);
  revalidateCourseContent(tags);
}
