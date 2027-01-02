"use server";

import { readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { makeInspectorLink, stopInspectorLink } from "@zoonk/core/teams/proof/inspector";
import { keepPastList, startStrangers } from "@zoonk/core/teams/proof/keep-past-list";
import { countLooseRecords } from "@zoonk/core/teams/proof/loose-records";
import { addPastTraining, sayWhoIsOnList } from "@zoonk/core/teams/proof/past-training";
import { seeRecord } from "@zoonk/core/teams/proof/see-record";
import { undoPastTraining } from "@zoonk/core/teams/proof/undo-past-training";
import { addLaw, changeLawSchedule } from "@zoonk/core/teams/required/add-law";
import { changeLawCourse } from "@zoonk/core/teams/required/change-law-course";
import { excusePerson } from "@zoonk/core/teams/required/excuse";
import { tellLawChange } from "@zoonk/core/teams/required/law-changes";
import { readPolicyFile } from "@zoonk/core/teams/required/read-policy-file";
import { readRequired } from "@zoonk/core/teams/required/read-required";
import { saveLawPart } from "@zoonk/core/teams/required/save-law-part";
import { seeModelText } from "@zoonk/core/teams/required/see-model-text";
import { tickDuty } from "@zoonk/core/teams/required/tick-duty";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";
import { findPeople } from "../find-people";
import { NOT_FOUND, type Sent, changeSent } from "./change-for";

const aboutTrainingSchema = z.object({ company: z.string(), trainingId: z.string() });

export async function addLawAction(sent: Unchecked<Sent<typeof addLaw>>) {
  return changeSent(addLaw, sent);
}

export async function changeLawScheduleAction(sent: Unchecked<Sent<typeof changeLawSchedule>>) {
  return changeSent(changeLawSchedule, sent);
}

export async function seeModelTextAction(
  sent: Unchecked<{ company: string; trainingId: string }>,
): Promise<z.output<typeof seeModelText.output>["model"]> {
  const { data } = aboutTrainingSchema.safeParse(sent);

  const answer =
    data &&
    (await readTeams(seeModelText, {
      company: data.company,
      input: { trainingId: data.trainingId },
    }));

  return answer?.status === "ready" ? answer.data.model : null;
}

/** Read and given back, to be looked over before it's saved. */
export async function readPolicyFileAction(company: Unchecked<string>, form: FormData) {
  const file = form.get("file");

  return typeof company === "string" && file instanceof File
    ? readPolicyFile({
        company,
        file: { bytes: new Uint8Array(await file.arrayBuffer()), contentType: file.type },
      })
    : NOT_FOUND;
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

const aboutPersonSchema = z.object({
  company: z.string(),
  personId: z.string(),
  trainingId: z.string(),
});

/** Null: there's none to correct, or whoever asks may not. */
export async function seeRecordAction(
  sent: Unchecked<z.input<typeof aboutPersonSchema>>,
): Promise<z.output<typeof seeRecord.output>["record"]> {
  const { data } = aboutPersonSchema.safeParse(sent);

  if (!data) {
    return null;
  }

  const { company, ...input } = data;
  const answer = await readTeams(seeRecord, { company, input });
  return answer.status === "ready" ? answer.data.record : null;
}

/** For a training with more people than its page lists. */
export async function findWhoToRemindAction(
  sent: Unchecked<z.input<typeof aboutTrainingSchema>>,
): Promise<{ id: string; name: string }[] | null> {
  const { data } = aboutTrainingSchema.safeParse(sent);

  if (!data) {
    return null;
  }

  const { company, trainingId } = data;
  const answer = await readTeams(readRequired, { company, input: { trainingId } });
  return answer.status === "ready" ? answer.data.remind.people : null;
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

export async function sayWhoIsOnListAction(sent: Unchecked<Sent<typeof sayWhoIsOnList>>) {
  return changeSent(sayWhoIsOnList, sent);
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
