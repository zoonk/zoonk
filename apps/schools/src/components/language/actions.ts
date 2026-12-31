"use server";
import { runChange } from "@/lib/run-change";
import { giveLanguageToClass } from "@zoonk/core/schools/courses/give-course";
import { setWeeklyMinutes } from "@zoonk/core/schools/language/language-weeks";
import { checkLanguageStart, moveLanguageStudent } from "@zoonk/core/schools/language/placement";
import { reviewLanguageWords } from "@zoonk/core/schools/language/review";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

export async function giveLanguageAction(
  sent: Unchecked<z.input<typeof giveLanguageToClass.input>>,
) {
  return runChange(giveLanguageToClass, sent);
}
export async function minutesAction(sent: Unchecked<z.input<typeof setWeeklyMinutes.input>>) {
  return runChange(setWeeklyMinutes, sent);
}
export async function moveLanguageAction(
  sent: Unchecked<z.input<typeof moveLanguageStudent.input>>,
) {
  return runChange(moveLanguageStudent, sent);
}
export async function checkLanguageAction(
  sent: Unchecked<z.input<typeof checkLanguageStart.input>>,
) {
  return runChange(checkLanguageStart, sent);
}

export async function reviewWordsAction(
  sent: Unchecked<z.input<typeof reviewLanguageWords.input>>,
) {
  return runChange(reviewLanguageWords, sent);
}
