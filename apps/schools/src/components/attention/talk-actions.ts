"use server";

import { runChange } from "@/lib/run-change";
import { openSchoolRecord } from "@zoonk/core/schools/access/run-school-capability";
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
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { type z } from "zod";

export type Talks = z.output<typeof seeToTalk.output>;
export type AbsenceNotice = NonNullable<z.output<typeof seeAbsenceNotice.output>>;

/** Opened by whoever came to the page, since each opening is written down. */
export async function openTalksAction(schoolId: Unchecked<string>): Promise<Talks | null> {
  const answer = isUuid(schoolId) ? await openSchoolRecord(seeToTalk, { schoolId }) : null;
  return answer?.status === "ready" ? answer.data : null;
}

export async function openNoticeAction(personId: Unchecked<string>): Promise<AbsenceNotice | null> {
  const answer = isUuid(personId) ? await openSchoolRecord(seeAbsenceNotice, { personId }) : null;
  return answer?.status === "ready" ? answer.data : null;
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
