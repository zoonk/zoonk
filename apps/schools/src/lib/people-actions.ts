"use server";

import {
  askSchoolNow,
  changeSchool,
  openSchoolRecord,
} from "@zoonk/core/schools/access/run-school-capability";
import { dropLateChange, keepLateChange } from "@zoonk/core/schools/late/late-changes";
import { changeStudentGrade } from "@zoonk/core/schools/people/change-grade";
import { addStudent, changePerson } from "@zoonk/core/schools/people/change-person";
import {
  addGuardian,
  changeCustody,
  removeGuardian,
  seeCustody,
} from "@zoonk/core/schools/people/custody";
import {
  leaveSchool,
  moveStudent,
  undoEnrollmentChange,
} from "@zoonk/core/schools/people/enrollments";
import { addContact, stopContact } from "@zoonk/core/schools/people/family";
import {
  removeHealthNote,
  saveHealthNote,
  seeHealth,
  settleAskedAlert,
} from "@zoonk/core/schools/people/health-notes";
import { saveHomeAddress } from "@zoonk/core/schools/people/home-address";
import { joinPeople, splitPeople } from "@zoonk/core/schools/people/join-people";
import { listPeople } from "@zoonk/core/schools/people/list-people";
import { saveStudentEmails } from "@zoonk/core/schools/people/student-emails";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { runChange } from "./run-change";

export type FoundStudent = { about: string; id: string; name: string };

const INVALID = { status: "invalid" } as const;
const MOST_FOUND = 8;
const findSchema = listPeople.input.pick({ query: true, schoolId: true });

export async function addStudentAction(input: Unchecked<z.input<typeof addStudent.input>>) {
  const parsed = addStudent.input.safeParse(input);
  return parsed.success ? changeSchool(addStudent, parsed.data) : INVALID;
}

export async function saveHomeAddressAction(
  input: Unchecked<z.input<typeof saveHomeAddress.input>>,
) {
  return runChange(saveHomeAddress, input);
}

export async function saveStudentEmailsAction(
  input: Unchecked<z.input<typeof saveStudentEmails.input>>,
) {
  return runChange(saveStudentEmails, input);
}

export async function changePersonAction(input: Unchecked<z.input<typeof changePerson.input>>) {
  const parsed = changePerson.input.safeParse(input);
  return parsed.success ? changeSchool(changePerson, parsed.data) : INVALID;
}

export async function moveStudentAction(input: Unchecked<z.input<typeof moveStudent.input>>) {
  const parsed = moveStudent.input.safeParse(input);
  return parsed.success ? changeSchool(moveStudent, parsed.data) : INVALID;
}

export async function changeGradeAction(
  input: Unchecked<z.input<typeof changeStudentGrade.input>>,
) {
  const parsed = changeStudentGrade.input.safeParse(input);
  return parsed.success ? changeSchool(changeStudentGrade, parsed.data) : INVALID;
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

const lateSchema = z.strictObject({
  ids: z.array(uuidSchema()).min(1),
  isKept: z.boolean(),
  schoolId: uuidSchema(),
});

/**
 * What a phone sent after its person left, kept as whoever says yes or thrown away: one by one, so a sheet that
 * can't be kept leaves the others kept. Says why the first of those couldn't.
 */
export async function answerLateChangesAction(sent: Unchecked<z.input<typeof lateSchema>>) {
  const parsed = lateSchema.safeParse(sent);

  if (!parsed.success) {
    return INVALID;
  }

  const { ids, isKept, schoolId } = parsed.data;
  const answers = [];

  for (const id of ids) {
    // oxlint-disable-next-line no-await-in-loop -- Two sheets of one test wait for each other anyway.
    answers.push(await runChange(isKept ? keepLateChange : dropLateChange, { id, schoolId }));
  }

  return answers.find(({ status }) => status !== "ready") ?? answers[0] ?? INVALID;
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

/** Students by any part of their name or their family's, as somebody types it. */
export async function findStudentsAction(
  sent: Unchecked<{ query: string; schoolId: string }>,
): Promise<FoundStudent[]> {
  const asked = findSchema.safeParse(sent);

  if (!asked.success) {
    return [];
  }

  const answer = await askSchoolNow(listPeople, { ...asked.data, kind: "students" });

  return answer.status === "ready"
    ? answer.data.people
        .slice(0, MOST_FOUND)
        .map(({ about, id, name }) => ({ about: about.join(", "), id, name }))
    : [];
}

export async function joinPeopleAction(input: Unchecked<z.input<typeof joinPeople.input>>) {
  const parsed = joinPeople.input.safeParse(input);
  return parsed.success ? changeSchool(joinPeople, parsed.data) : INVALID;
}

export async function splitPeopleAction(input: Unchecked<z.input<typeof splitPeople.input>>) {
  const parsed = splitPeople.input.safeParse(input);
  return parsed.success ? changeSchool(splitPeople, parsed.data) : INVALID;
}
