"use server";

import { type ChangeAnswer, runChange } from "@/lib/run-change";
import {
  addClassSubject,
  addStudentsToClass,
  changeClass,
  removeClass,
  removeClassSubject,
  setClassCurriculum,
} from "@zoonk/core/schools/classes/change-class";
import { makeClass } from "@zoonk/core/schools/classes/make-class";
import { addNamedSubject } from "@zoonk/core/schools/classes/own-subjects";
import { setClassHours } from "@zoonk/core/schools/classes/set-class-hours";
import {
  setClassTeacher,
  setSubjectTeacher,
  setTeaching,
} from "@zoonk/core/schools/classes/teachers";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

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

export async function addNamedSubjectAction(
  sent: Unchecked<z.input<typeof addNamedSubject.input>>,
) {
  return runChange(addNamedSubject, sent);
}

export async function removeSubjectAction(classSubjectId: Unchecked<string>) {
  return runChange(removeClassSubject, { classSubjectId });
}

export async function setClassHoursAction(sent: Unchecked<z.input<typeof setClassHours.input>>) {
  return runChange(setClassHours, sent);
}

export async function setClassTeacherAction(
  sent: Unchecked<z.input<typeof setClassTeacher.input>>,
) {
  return runChange(setClassTeacher, sent);
}

export async function setTeachingAction(sent: Unchecked<z.input<typeof setTeaching.input>>) {
  return runChange(setTeaching, sent);
}

const MOST_GRADES = 30;

const subjectSchema = z.strictObject({
  curricula: z.array(setClassCurriculum.input).max(MOST_GRADES),
  hours: setClassHours.input.optional(),
  teacher: setSubjectTeacher.input.optional(),
});

/** What one sheet changed about a subject, in one request. It stops at the first that's refused. */
export async function saveSubjectAction(
  sent: Unchecked<z.input<typeof subjectSchema>>,
): Promise<ChangeAnswer<object>> {
  const parsed = subjectSchema.safeParse(sent);

  if (!parsed.success) {
    return { message: parsed.error.message, status: "invalid" };
  }

  const { curricula, hours, teacher } = parsed.data;

  const changes: (() => Promise<ChangeAnswer<object>>)[] = [
    ...(teacher ? [() => runChange(setSubjectTeacher, teacher)] : []),
    ...(hours ? [() => runChange(setClassHours, hours)] : []),
    ...curricula.map((curriculum) => () => runChange(setClassCurriculum, curriculum)),
  ];

  return changes.reduce<Promise<ChangeAnswer<object>>>(
    async (earlier, change) => {
      const answer = await earlier;
      return answer.status === "ready" ? change() : answer;
    },
    Promise.resolve({ data: {}, status: "ready" }),
  );
}
