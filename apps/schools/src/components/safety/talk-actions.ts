"use server";

import { changeSchool, openSchoolRecord } from "@zoonk/core/schools/access/run-school-capability";
import { askForPerson, goToStudent, sayWeTalked } from "@zoonk/core/schools/safety/asks";
import { seeAsks } from "@zoonk/core/schools/safety/see-asks";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { type z } from "zod";
import { type Talk, readAskCount, readTalk } from "./read-talk";

/** The student signed in here. Nobody else has this page. */
async function getStudentId(): Promise<string | null> {
  const mine = await getMyName();
  return mine?.isStudent ? mine.personId : null;
}

/** What the page shows after pressing. Null when it didn't get through. */
export async function askForPersonAction(helperId: Unchecked<string | null>): Promise<Talk | null> {
  const personId = await getStudentId();

  const answer =
    personId &&
    (await changeSchool(askForPerson, { helperId: isUuid(helperId) ? helperId : null, personId }));

  return answer && answer.status === "ready" ? readTalk(personId) : null;
}

export async function readTalkAction(): Promise<Talk | null> {
  const personId = await getStudentId();
  return personId ? readTalk(personId) : null;
}

export async function countAsksAction(schoolId: Unchecked<string>): Promise<number> {
  return isUuid(schoolId) ? readAskCount(schoolId) : 0;
}

/** Opened by a press, since each opening is written down. */
export async function openAsksAction(
  schoolId: Unchecked<string>,
): Promise<z.output<typeof seeAsks.output> | null> {
  const answer = isUuid(schoolId) ? await openSchoolRecord(seeAsks, { schoolId }) : null;
  return answer?.status === "ready" ? answer.data : null;
}

export async function goToStudentAction(personId: Unchecked<string>): Promise<boolean> {
  const answer = isUuid(personId) ? await changeSchool(goToStudent, { personId }) : null;
  return answer?.status === "ready";
}

export async function sayWeTalkedAction(
  input: Unchecked<z.input<typeof sayWeTalked.input>>,
): Promise<boolean> {
  const sent = sayWeTalked.input.safeParse(input);
  const answer = sent.success ? await changeSchool(sayWeTalked, sent.data) : null;
  return answer?.status === "ready";
}
