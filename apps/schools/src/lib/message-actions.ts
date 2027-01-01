"use server";

import {
  callFamily,
  sayNoAnswer,
  sayWhatTheySaid,
  sayWhereTheyAre,
} from "@zoonk/core/schools/absences/look-for-child";
import { seeAlarms } from "@zoonk/core/schools/absences/see-alarms";
import { askSchoolNow } from "@zoonk/core/schools/access/run-school-capability";
import { cancelMeeting, offerMeetings } from "@zoonk/core/schools/meetings/offer-times";
import { openMessage } from "@zoonk/core/schools/messages/open-message";
import { changeQuietHours } from "@zoonk/core/schools/messages/quiet-hours-settings";
import { remindReader } from "@zoonk/core/schools/messages/remind-reader";
import {
  sendMessage,
  sendToSchool,
  takeBackMessage,
  writeInTalk,
} from "@zoonk/core/schools/messages/send-message";
import { tellAboutReading } from "@zoonk/core/schools/messages/tell-about-reading";
import { writeToTeacher } from "@zoonk/core/schools/messages/write-to-teacher";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { type z } from "zod";
import { runChange } from "./run-change";

export async function sendMessageAction(sent: Unchecked<z.input<typeof sendMessage.input>>) {
  return runChange(sendMessage, sent);
}

export async function sendToSchoolAction(sent: Unchecked<z.input<typeof sendToSchool.input>>) {
  return runChange(sendToSchool, sent);
}

export async function takeBackMessageAction(
  sent: Unchecked<z.input<typeof takeBackMessage.input>>,
) {
  return runChange(takeBackMessage, sent);
}

export async function remindReaderAction(sent: Unchecked<z.input<typeof remindReader.input>>) {
  return runChange(remindReader, sent);
}

export async function writeInTalkAction(sent: Unchecked<z.input<typeof writeInTalk.input>>) {
  return runChange(writeInTalk, sent);
}

export async function writeToTeacherAction(sent: Unchecked<z.input<typeof writeToTeacher.input>>) {
  return runChange(writeToTeacher, sent);
}

export async function openTalkAction(sent: Unchecked<z.input<typeof openMessage.input>>) {
  return runChange(openMessage, sent);
}

export async function offerMeetingsAction(sent: Unchecked<z.input<typeof offerMeetings.input>>) {
  return runChange(offerMeetings, sent);
}

export async function cancelMeetingAction(sent: Unchecked<z.input<typeof cancelMeeting.input>>) {
  return runChange(cancelMeeting, sent);
}

export async function callFamilyAction(sent: Unchecked<z.input<typeof callFamily.input>>) {
  return runChange(callFamily, sent);
}

export async function sayNoAnswerAction(sent: Unchecked<z.input<typeof sayNoAnswer.input>>) {
  return runChange(sayNoAnswer, sent);
}

export async function sayWhatTheySaidAction(
  sent: Unchecked<z.input<typeof sayWhatTheySaid.input>>,
) {
  return runChange(sayWhatTheySaid, sent);
}

export async function sayWhereTheyAreAction(
  sent: Unchecked<z.input<typeof sayWhereTheyAre.input>>,
) {
  return runChange(sayWhereTheyAre, sent);
}

/** Asked again and again by an open page, so it keeps nothing. Null for whoever may not see it. */
export async function lookForAlarmsAction(schoolId: Unchecked<string>) {
  const answer = isUuid(schoolId) ? await askSchoolNow(seeAlarms, { schoolId }) : null;
  return answer?.status === "ready" ? answer.data : null;
}

export async function changeQuietHoursAction(
  sent: Unchecked<z.input<typeof changeQuietHours.input>>,
) {
  return runChange(changeQuietHours, sent);
}

export async function tellAboutReadingAction(
  sent: Unchecked<z.input<typeof tellAboutReading.input>>,
) {
  const answer = await runChange(tellAboutReading, sent);

  // Somebody else pressed it first. It was sent, which is what the page read again says.
  return answer.status === "refused" && answer.reason === "alreadyTold"
    ? { data: { people: 0 }, status: "ready" as const }
    : answer;
}
