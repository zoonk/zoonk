"use server";

import { runChange } from "@/lib/run-change";
import {
  giveCourseToClass,
  giveCourseToGrade,
  takeCourseFromClass,
  takeCourseFromGrade,
} from "@zoonk/core/schools/courses/give-course";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

type ToClass = z.input<typeof giveCourseToClass.input>;
type ToGrade = z.input<typeof giveCourseToGrade.input>;

export async function giveToGradeAction(sent: Unchecked<ToGrade>) {
  return runChange(giveCourseToGrade, sent);
}

export async function giveToClassAction(sent: Unchecked<ToClass>) {
  return runChange(giveCourseToClass, sent);
}

export async function takeFromGradeAction(
  sent: Unchecked<z.input<typeof takeCourseFromGrade.input>>,
) {
  return runChange(takeCourseFromGrade, sent);
}

export async function takeFromClassAction(
  sent: Unchecked<z.input<typeof takeCourseFromClass.input>>,
) {
  return runChange(takeCourseFromClass, sent);
}
