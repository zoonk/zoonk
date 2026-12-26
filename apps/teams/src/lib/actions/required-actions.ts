"use server";

import { makeInspectorLink, stopInspectorLink } from "@zoonk/core/teams/proof/inspector";
import { keepPastList, startStrangers } from "@zoonk/core/teams/proof/keep-past-list";
import { countLooseRecords } from "@zoonk/core/teams/proof/loose-records";
import { addPastTraining } from "@zoonk/core/teams/proof/past-training";
import { undoPastTraining } from "@zoonk/core/teams/proof/undo-past-training";
import { addLaw, changeLawSchedule } from "@zoonk/core/teams/required/add-law";
import { changeLawCourse } from "@zoonk/core/teams/required/change-law-course";
import { excusePerson } from "@zoonk/core/teams/required/excuse";
import { tellLawChange } from "@zoonk/core/teams/required/law-changes";
import { saveLawPart } from "@zoonk/core/teams/required/save-law-part";
import { tickDuty } from "@zoonk/core/teams/required/tick-duty";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { findPeople } from "../find-people";
import { type Sent, changeSent } from "./change-for";

export async function addLawAction(sent: Unchecked<Sent<typeof addLaw>>) {
  return changeSent(addLaw, sent);
}

export async function changeLawScheduleAction(sent: Unchecked<Sent<typeof changeLawSchedule>>) {
  return changeSent(changeLawSchedule, sent);
}

export async function saveLawPartAction(sent: Unchecked<Sent<typeof saveLawPart>>) {
  return changeSent(saveLawPart, sent);
}

/** Only whoever can be asked something today, so nobody is offered and then refused. */
export async function findAnswerersAction(company: Unchecked<string>, search: Unchecked<string>) {
  return findPeople({ company, isInside: true, search });
}

export async function excusePersonAction(sent: Unchecked<Sent<typeof excusePerson>>) {
  return changeSent(excusePerson, sent);
}

export async function changeLawCourseAction(sent: Unchecked<Sent<typeof changeLawCourse>>) {
  return changeSent(changeLawCourse, sent);
}

export async function tellLawChangeAction(sent: Unchecked<Sent<typeof tellLawChange>>) {
  return changeSent(tellLawChange, sent);
}

export async function tickDutyAction(sent: Unchecked<Sent<typeof tickDuty>>) {
  return changeSent(tickDuty, sent);
}

export async function makeInspectorLinkAction(sent: Unchecked<Sent<typeof makeInspectorLink>>) {
  return changeSent(makeInspectorLink, sent);
}

export async function stopInspectorLinkAction(sent: Unchecked<Sent<typeof stopInspectorLink>>) {
  return changeSent(stopInspectorLink, sent);
}

export async function startStrangersAction(sent: Unchecked<Sent<typeof startStrangers>>) {
  return changeSent(startStrangers, sent);
}

export async function keepPastListAction(sent: Unchecked<Sent<typeof keepPastList>>) {
  return changeSent(keepPastList, sent);
}

export async function addPastTrainingAction(sent: Unchecked<Sent<typeof addPastTraining>>) {
  return changeSent(addPastTraining, sent);
}

export async function countLooseRecordsAction(sent: Unchecked<Sent<typeof countLooseRecords>>) {
  return changeSent(countLooseRecords, sent);
}

export async function undoPastTrainingAction(sent: Unchecked<Sent<typeof undoPastTraining>>) {
  return changeSent(undoPastTraining, sent);
}
