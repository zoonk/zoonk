import { revalidateCourseContent } from "@zoonk/core/cache/revalidate-course-content";
import { SCHOOL_LIBRARY_CACHE_TAG } from "@zoonk/core/cache/tags";
import {
  checkHeardQuestions,
  draftHeardQuestions,
  isHeardQuestionClear,
  listSilentLines,
  planHeardDrawings,
  storeHeardQuestions,
} from "@zoonk/core/library/items/heard-questions";
import {
  checkSchoolQuestions,
  storeSchoolQuestions,
  writeSchoolQuestions,
} from "@zoonk/core/library/items/school-questions";
import { type KeptAt } from "@zoonk/core/library/official-units/writing-rows";
import { payOnce } from "./pay-once";

export async function writeQuestionsStep(
  input: Parameters<typeof writeSchoolQuestions>[0],
  at: KeptAt | null,
) {
  "use step";
  return payOnce(at, () => writeSchoolQuestions(input));
}

export async function checkQuestionsStep(
  input: Parameters<typeof checkSchoolQuestions>[0],
  at: KeptAt | null,
) {
  "use step";
  return payOnce(at, () => checkSchoolQuestions(input));
}

/** Teachers see them from here on. */
export async function storeQuestionsStep(
  input: Parameters<typeof storeSchoolQuestions>[0],
): Promise<number> {
  "use step";
  const count = await storeSchoolQuestions(input);
  revalidateCourseContent([SCHOOL_LIBRARY_CACHE_TAG]);
  return count;
}

export async function draftHeardQuestionsStep(
  input: Parameters<typeof draftHeardQuestions>[0],
  at: KeptAt | null,
) {
  "use step";
  return payOnce(at, () => draftHeardQuestions(input));
}

export async function checkHeardQuestionsStep(
  input: Parameters<typeof checkHeardQuestions>[0],
  at: KeptAt | null,
) {
  "use step";
  return payOnce(at, () => checkHeardQuestions(input));
}

export async function planHeardDrawingsStep(input: Parameters<typeof planHeardDrawings>[0]) {
  "use step";
  return planHeardDrawings(input);
}

export async function isHeardQuestionClearStep(
  input: Parameters<typeof isHeardQuestionClear>[0],
  at: KeptAt | null,
): Promise<boolean> {
  "use step";
  return payOnce(at, () => isHeardQuestionClear(input));
}

export async function listSilentLinesStep(
  input: Parameters<typeof listSilentLines>[0],
): Promise<string[]> {
  "use step";
  return listSilentLines(input);
}

export async function storeHeardQuestionsStep(
  input: Parameters<typeof storeHeardQuestions>[0],
): Promise<number> {
  "use step";
  const count = await storeHeardQuestions(input);
  revalidateCourseContent([SCHOOL_LIBRARY_CACHE_TAG]);
  return count;
}
