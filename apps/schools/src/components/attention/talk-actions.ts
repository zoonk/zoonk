"use server";

import { runChange } from "@/lib/run-change";
import { askSchoolNow, openSchoolRecord } from "@zoonk/core/schools/access/run-school-capability";
import { seeAbsenceNotice } from "@zoonk/core/schools/attention/absence-notice";
import {
  addToTalk,
  bringTalkBack,
  comeBackTo,
  endTalk,
  planTalk,
  sayItHelped,
  tickTalk,
} from "@zoonk/core/schools/attention/change-talks";
import { seeToTalk } from "@zoonk/core/schools/attention/see-to-talk";
import { listPeople } from "@zoonk/core/schools/people/list-people";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { type z } from "zod";

export type Talks = z.output<typeof seeToTalk.output>;
export type AbsenceNotice = NonNullable<z.output<typeof seeAbsenceNotice.output>>;
export type FoundStudent = { about: string; id: string; name: string };

const MOST_FOUND = 6;
const findSchema = listPeople.input.pick({ query: true, schoolId: true });

/** Opened by whoever came to the page, since each opening is written down. */
export async function openTalksAction(schoolId: Unchecked<string>): Promise<Talks | null> {
  const answer = isUuid(schoolId) ? await openSchoolRecord(seeToTalk, { schoolId }) : null;
  return answer?.status === "ready" ? answer.data : null;
}

export async function openNoticeAction(personId: Unchecked<string>): Promise<AbsenceNotice | null> {
  const answer = isUuid(personId) ? await openSchoolRecord(seeAbsenceNotice, { personId }) : null;
  return answer?.status === "ready" ? answer.data : null;
}

/** Students by any part of a name, as somebody types it. */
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

export async function addToTalkAction(sent: Unchecked<z.input<typeof addToTalk.input>>) {
  return runChange(addToTalk, sent);
}

export async function comeBackToAction(sent: Unchecked<z.input<typeof comeBackTo.input>>) {
  return runChange(comeBackTo, sent);
}

export async function planTalkAction(sent: Unchecked<z.input<typeof planTalk.input>>) {
  return runChange(planTalk, sent);
}

export async function tickTalkAction(sent: Unchecked<z.input<typeof tickTalk.input>>) {
  return runChange(tickTalk, sent);
}

export async function sayItHelpedAction(sent: Unchecked<z.input<typeof sayItHelped.input>>) {
  return runChange(sayItHelped, sent);
}

export async function endTalkAction(sent: Unchecked<z.input<typeof endTalk.input>>) {
  return runChange(endTalk, sent);
}

export async function bringTalkBackAction(sent: Unchecked<z.input<typeof bringTalkBack.input>>) {
  return runChange(bringTalkBack, sent);
}
