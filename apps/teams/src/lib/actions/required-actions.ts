"use server";

import { changeTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { makeInspectorLink, stopInspectorLink } from "@zoonk/core/teams/proof/inspector";
import { addPastTraining, undoPastTraining } from "@zoonk/core/teams/proof/past-training";
import { changeLawCourse } from "@zoonk/core/teams/required/change-law-course";
import { excusePerson } from "@zoonk/core/teams/required/excuse";
import { tellLawChange } from "@zoonk/core/teams/required/law-changes";
import { answerLawQuestion } from "@zoonk/core/teams/required/law-list";
import { saveLawPart, setUpLaws } from "@zoonk/core/teams/required/set-up-laws";
import { tickDuty } from "@zoonk/core/teams/required/tick-duty";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const INVALID = { message: "Not what this takes", status: "invalid" } as const;

function sentTo<Input extends z.ZodObject>(capability: { input: Input }) {
  return z.object({ company: z.string(), input: capability.input });
}

const answerSchema = sentTo(answerLawQuestion);
const setUpSchema = sentTo(setUpLaws);
const partSchema = sentTo(saveLawPart);
const excuseSchema = sentTo(excusePerson);
const changeSchema = sentTo(changeLawCourse);
const tellSchema = sentTo(tellLawChange);
const tickSchema = sentTo(tickDuty);
const linkSchema = sentTo(makeInspectorLink);
const stopSchema = sentTo(stopInspectorLink);
const addSchema = sentTo(addPastTraining);
const undoSchema = sentTo(undoPastTraining);

export async function answerLawQuestionAction(sent: Unchecked<z.input<typeof answerSchema>>) {
  const { data } = answerSchema.safeParse(sent);
  return data ? changeTeams(answerLawQuestion, data) : INVALID;
}

export async function setUpLawsAction(sent: Unchecked<z.input<typeof setUpSchema>>) {
  const { data } = setUpSchema.safeParse(sent);
  return data ? changeTeams(setUpLaws, data) : INVALID;
}

export async function saveLawPartAction(sent: Unchecked<z.input<typeof partSchema>>) {
  const { data } = partSchema.safeParse(sent);
  return data ? changeTeams(saveLawPart, data) : INVALID;
}

export async function excusePersonAction(sent: Unchecked<z.input<typeof excuseSchema>>) {
  const { data } = excuseSchema.safeParse(sent);
  return data ? changeTeams(excusePerson, data) : INVALID;
}

export async function changeLawCourseAction(sent: Unchecked<z.input<typeof changeSchema>>) {
  const { data } = changeSchema.safeParse(sent);
  return data ? changeTeams(changeLawCourse, data) : INVALID;
}

export async function tellLawChangeAction(sent: Unchecked<z.input<typeof tellSchema>>) {
  const { data } = tellSchema.safeParse(sent);
  return data ? changeTeams(tellLawChange, data) : INVALID;
}

export async function tickDutyAction(sent: Unchecked<z.input<typeof tickSchema>>) {
  const { data } = tickSchema.safeParse(sent);
  return data ? changeTeams(tickDuty, data) : INVALID;
}

export async function makeInspectorLinkAction(sent: Unchecked<z.input<typeof linkSchema>>) {
  const { data } = linkSchema.safeParse(sent);
  return data ? changeTeams(makeInspectorLink, data) : INVALID;
}

export async function stopInspectorLinkAction(sent: Unchecked<z.input<typeof stopSchema>>) {
  const { data } = stopSchema.safeParse(sent);
  return data ? changeTeams(stopInspectorLink, data) : INVALID;
}

export async function addPastTrainingAction(sent: Unchecked<z.input<typeof addSchema>>) {
  const { data } = addSchema.safeParse(sent);
  return data ? changeTeams(addPastTraining, data) : INVALID;
}

export async function undoPastTrainingAction(sent: Unchecked<z.input<typeof undoSchema>>) {
  const { data } = undoSchema.safeParse(sent);
  return data ? changeTeams(undoPastTraining, data) : INVALID;
}
