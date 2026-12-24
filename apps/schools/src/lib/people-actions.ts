"use server";

import { changeSchool, openSchoolRecord } from "@zoonk/core/schools/access/run-school-capability";
import {
  dropLateAttendance,
  keepLateAttendance,
} from "@zoonk/core/schools/attendance/late-attendance";
import { addStudent, changePerson } from "@zoonk/core/schools/people/change-person";
import {
  leaveSchool,
  moveStudent,
  undoEnrollmentChange,
} from "@zoonk/core/schools/people/enrollments";
import {
  addContact,
  addGuardian,
  changeCustody,
  removeGuardian,
  seeCustody,
  stopContact,
} from "@zoonk/core/schools/people/family";
import { getPeople } from "@zoonk/core/schools/people/get-people";
import {
  removeHealthNote,
  saveHealthNote,
  seeHealth,
  settleAskedAlert,
} from "@zoonk/core/schools/people/health-notes";
import { joinPeople, splitPeople } from "@zoonk/core/schools/people/join-people";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { type z } from "zod";
import { runChange } from "./run-change";

const INVALID = { status: "invalid" } as const;

export async function addStudentAction(input: Unchecked<z.input<typeof addStudent.input>>) {
  const parsed = addStudent.input.safeParse(input);
  return parsed.success ? changeSchool(addStudent, parsed.data) : INVALID;
}

export async function changePersonAction(input: Unchecked<z.input<typeof changePerson.input>>) {
  const parsed = changePerson.input.safeParse(input);
  return parsed.success ? changeSchool(changePerson, parsed.data) : INVALID;
}

export async function moveStudentAction(input: Unchecked<z.input<typeof moveStudent.input>>) {
  const parsed = moveStudent.input.safeParse(input);
  return parsed.success ? changeSchool(moveStudent, parsed.data) : INVALID;
}

export async function leaveSchoolAction(input: Unchecked<z.input<typeof leaveSchool.input>>) {
  const parsed = leaveSchool.input.safeParse(input);
  return parsed.success ? changeSchool(leaveSchool, parsed.data) : INVALID;
}

export async function undoEnrollmentAction(
  input: Unchecked<z.input<typeof undoEnrollmentChange.input>>,
) {
  const parsed = undoEnrollmentChange.input.safeParse(input);
  return parsed.success ? changeSchool(undoEnrollmentChange, parsed.data) : INVALID;
}

/** Opened by a press, since each opening of what an adult may do is in the school's history. */
export async function openCustodyAction(personId: Unchecked<string>) {
  return isUuid(personId) ? openSchoolRecord(seeCustody, { personId }) : INVALID;
}

export async function changeCustodyAction(input: Unchecked<z.input<typeof changeCustody.input>>) {
  const parsed = changeCustody.input.safeParse(input);
  return parsed.success ? changeSchool(changeCustody, parsed.data) : INVALID;
}

/** Attendance a phone sent after its person left, kept as whoever says yes or thrown away. */
export async function answerLateAttendanceAction(
  input: Unchecked<z.input<typeof keepLateAttendance.input>>,
  isKept: Unchecked<boolean>,
) {
  return runChange(isKept === true ? keepLateAttendance : dropLateAttendance, input);
}

/** Opened by a press for the same reason. */
export async function openHealthAction(personId: Unchecked<string>) {
  return isUuid(personId) ? openSchoolRecord(seeHealth, { personId }) : INVALID;
}

export async function saveHealthNoteAction(input: Unchecked<z.input<typeof saveHealthNote.input>>) {
  return runChange(saveHealthNote, input);
}

export async function removeHealthNoteAction(
  input: Unchecked<z.input<typeof removeHealthNote.input>>,
) {
  return runChange(removeHealthNote, input);
}

export async function settleAskedAlertAction(
  input: Unchecked<z.input<typeof settleAskedAlert.input>>,
) {
  return runChange(settleAskedAlert, input);
}

export async function addGuardianAction(input: Unchecked<z.input<typeof addGuardian.input>>) {
  const parsed = addGuardian.input.safeParse(input);
  return parsed.success ? changeSchool(addGuardian, parsed.data) : INVALID;
}

export async function removeGuardianAction(input: Unchecked<z.input<typeof removeGuardian.input>>) {
  const parsed = removeGuardian.input.safeParse(input);
  return parsed.success ? changeSchool(removeGuardian, parsed.data) : INVALID;
}

export async function addContactAction(input: Unchecked<z.input<typeof addContact.input>>) {
  const parsed = addContact.input.safeParse(input);
  return parsed.success ? changeSchool(addContact, parsed.data) : INVALID;
}

export async function stopContactAction(input: Unchecked<z.input<typeof stopContact.input>>) {
  const parsed = stopContact.input.safeParse(input);
  return parsed.success ? changeSchool(stopContact, parsed.data) : INVALID;
}

/** Students whose name or family's name holds what was typed, for "same person as". */
export async function findStudentsAction(schoolId: Unchecked<string>, query: Unchecked<string>) {
  if (!isUuid(schoolId) || typeof query !== "string") {
    return [];
  }

  const found = await getPeople({ kind: "students", query, schoolId, skip: 0 });
  return found.status === "ready" ? found.data.people : [];
}

export async function joinPeopleAction(input: Unchecked<z.input<typeof joinPeople.input>>) {
  const parsed = joinPeople.input.safeParse(input);
  return parsed.success ? changeSchool(joinPeople, parsed.data) : INVALID;
}

export async function splitPeopleAction(input: Unchecked<z.input<typeof splitPeople.input>>) {
  const parsed = splitPeople.input.safeParse(input);
  return parsed.success ? changeSchool(splitPeople, parsed.data) : INVALID;
}
