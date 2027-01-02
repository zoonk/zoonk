"use server";

import { runChange } from "@/lib/run-change";
import { askSchoolNow } from "@zoonk/core/schools/access/run-school-capability";
import {
  bringCurriculum,
  previewOwnCurriculum,
  removeOwnCurriculum,
  setYearCurriculum,
} from "@zoonk/core/schools/settings/curricula";
import { changeGrading, previewGrading } from "@zoonk/core/schools/settings/grading";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

/** What a change to the marks would do, asked before it's made. */
export async function previewGradingAction(sent: Unchecked<z.input<typeof previewGrading.input>>) {
  const parsed = previewGrading.input.safeParse(sent);

  return parsed.success
    ? askSchoolNow(previewGrading, parsed.data)
    : { message: parsed.error.message, status: "invalid" as const };
}

export async function changeGradingAction(sent: Unchecked<z.input<typeof changeGrading.input>>) {
  return runChange(changeGrading, sent);
}

export async function setCurriculumAction(
  sent: Unchecked<z.input<typeof setYearCurriculum.input>>,
) {
  return runChange(setYearCurriculum, sent);
}

export async function previewCurriculumAction(
  sent: Unchecked<z.input<typeof previewOwnCurriculum.input>>,
) {
  const parsed = previewOwnCurriculum.input.safeParse(sent);

  return parsed.success
    ? askSchoolNow(previewOwnCurriculum, parsed.data)
    : { message: parsed.error.message, status: "invalid" as const };
}

export async function bringCurriculumAction(
  sent: Unchecked<z.input<typeof bringCurriculum.input>>,
) {
  return runChange(bringCurriculum, sent);
}

export async function removeCurriculumAction(
  sent: Unchecked<z.input<typeof removeOwnCurriculum.input>>,
) {
  return runChange(removeOwnCurriculum, sent);
}
