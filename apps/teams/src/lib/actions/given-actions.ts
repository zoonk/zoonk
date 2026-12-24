"use server";

import { readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { changeDay, changeTheirDay } from "@zoonk/core/teams/giving/change-day";
import { seeGiving } from "@zoonk/core/teams/giving/see-giving";
import { stopGiving, takeBack } from "@zoonk/core/teams/giving/stop-giving";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type Input, NOT_FOUND, changeFor } from "./change-for";

/** What stopping something would do, read as somebody asks to. */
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
