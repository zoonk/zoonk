"use server";

import { runChange } from "@/lib/run-change";
import {
  addClassSubject,
  addStudentsToClass,
  changeClass,
  removeClass,
  removeClassSubject,
  setClassCurriculum,
  setSubjectHours,
} from "@zoonk/core/schools/classes/change-class";
import { makeClass } from "@zoonk/core/schools/classes/make-class";
import { setClassTeacher, setSubjectTeacher } from "@zoonk/core/schools/classes/teachers";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

export async function makeClassAction(sent: Unchecked<z.input<typeof makeClass.input>>) {
  return runChange(makeClass, sent);
}

export async function changeClassAction(sent: Unchecked<z.input<typeof changeClass.input>>) {
  return runChange(changeClass, sent);
}

export async function removeClassAction(classId: Unchecked<string>) {
  return runChange(removeClass, { classId });
}

export async function addStudentsAction(sent: Unchecked<z.input<typeof addStudentsToClass.input>>) {
  return runChange(addStudentsToClass, sent);
}

export async function addSubjectAction(sent: Unchecked<z.input<typeof addClassSubject.input>>) {
  return runChange(addClassSubject, sent);
}

export async function removeSubjectAction(classSubjectId: Unchecked<string>) {
  return runChange(removeClassSubject, { classSubjectId });
}

export async function setHoursAction(sent: Unchecked<z.input<typeof setSubjectHours.input>>) {
  return runChange(setSubjectHours, sent);
}

export async function setClassTeacherAction(
  sent: Unchecked<z.input<typeof setClassTeacher.input>>,
) {
  return runChange(setClassTeacher, sent);
}

export async function setSubjectTeacherAction(
  sent: Unchecked<z.input<typeof setSubjectTeacher.input>>,
) {
  return runChange(setSubjectTeacher, sent);
}

export async function setClassCurriculumAction(
  sent: Unchecked<z.input<typeof setClassCurriculum.input>>,
) {
  return runChange(setClassCurriculum, sent);
}
