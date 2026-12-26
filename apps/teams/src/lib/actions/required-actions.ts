"use server";

import { readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { listPeople } from "@zoonk/core/teams/people/list-people";
import { makeInspectorLink, stopInspectorLink } from "@zoonk/core/teams/proof/inspector";
import { countLooseRecords } from "@zoonk/core/teams/proof/loose-records";
import { addPastTraining, undoPastTraining } from "@zoonk/core/teams/proof/past-training";
import { changeLawCourse } from "@zoonk/core/teams/required/change-law-course";
import { excusePerson } from "@zoonk/core/teams/required/excuse";
import { tellLawChange } from "@zoonk/core/teams/required/law-changes";
import { answerLawQuestion } from "@zoonk/core/teams/required/law-list";
import { saveLawPart, setUpLaws } from "@zoonk/core/teams/required/set-up-laws";
import { tickDuty } from "@zoonk/core/teams/required/tick-duty";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type Sent, changeSent } from "./change-for";

export async function answerLawQuestionAction(sent: Unchecked<Sent<typeof answerLawQuestion>>) {
  return changeSent(answerLawQuestion, sent);
}

export async function setUpLawsAction(sent: Unchecked<Sent<typeof setUpLaws>>) {
  return changeSent(setUpLaws, sent);
}

export async function saveLawPartAction(sent: Unchecked<Sent<typeof saveLawPart>>) {
  return changeSent(saveLawPart, sent);
}

/** Only whoever can be asked something today, so nobody is offered and then refused. */
export async function findAnswerersAction(
  company: Unchecked<string>,
  search: Unchecked<string>,
): Promise<{ id: string; name: string }[] | null> {
  if (typeof company !== "string" || typeof search !== "string") {
    return null;
  }

  const found = await readTeams(listPeople, { company, input: { isInside: true, search } });
  return found.status === "ready" ? found.data.people.map(({ id, name }) => ({ id, name })) : null;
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

export async function addPastTrainingAction(sent: Unchecked<Sent<typeof addPastTraining>>) {
  return changeSent(addPastTraining, sent);
}

export async function countLooseRecordsAction(sent: Unchecked<Sent<typeof countLooseRecords>>) {
  return changeSent(countLooseRecords, sent);
}

export async function undoPastTrainingAction(sent: Unchecked<Sent<typeof undoPastTraining>>) {
  return changeSent(undoPastTraining, sent);
}
