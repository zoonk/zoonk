"use server";

import { readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { changeDay, changeTheirDay } from "@zoonk/core/teams/giving/change-day";
import { seeGiving } from "@zoonk/core/teams/giving/see-giving";
import { stopGiving, takeBack } from "@zoonk/core/teams/giving/stop-giving";
import { askForLesson } from "@zoonk/core/teams/lessons/write-ahead";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type Input, NOT_FOUND, changeFor, changeOwnFor } from "./change-for";

export async function seeGivingAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof seeGiving>>,
) {
  const { data } = seeGiving.input.safeParse(input);

  return typeof company === "string" && data
    ? readTeams(seeGiving, { company, input: data })
    : NOT_FOUND;
}

export async function stopGivingAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof stopGiving>>,
) {
  return changeFor(stopGiving, company, input);
}

export async function takeBackAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof takeBack>>,
) {
  return changeFor(takeBack, company, input);
}

export async function changeDayAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changeDay>>,
) {
  return changeFor(changeDay, company, input);
}

export async function changeTheirDayAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changeTheirDay>>,
) {
  return changeFor(changeTheirDay, company, input);
}

/** On the company's bill, at the press of whoever got to it. */
export async function askForLessonAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof askForLesson>>,
) {
  return changeOwnFor(askForLesson, company, input);
}
