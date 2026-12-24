"use server";

import { changeSchool, openSchoolRecord } from "@zoonk/core/schools/access/run-school-capability";
import {
  askForPersonNow,
  goToStudent,
  sayWeTalked,
  seeAsks,
} from "@zoonk/core/schools/safety/asks";
import { getMe } from "@zoonk/core/schools/student/me";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { type z } from "zod";
import { type Talk, readAskCount, readTalk } from "./read-talk";

/** What the page shows after pressing. Null when it didn't get through. */
export async function askForPersonAction(): Promise<Talk | null> {
  const me = await getMe();
  const answer = me && (await askForPersonNow({ personId: me.personId }));
  return answer?.status === "ready" ? readTalk(me?.personId ?? "") : null;
}

export async function readTalkAction(): Promise<Talk | null> {
  const me = await getMe();
  return me && readTalk(me.personId);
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
