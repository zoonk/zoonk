"use server";

import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { changeBuddy } from "@zoonk/core/teams/path/change-buddy";
import { changePath } from "@zoonk/core/teams/path/change-path";
import { answerForNewPerson, answerForWhoTheyLead } from "@zoonk/core/teams/path/for-new-people";
import { givePath, stopPath } from "@zoonk/core/teams/path/give-path";
import { dropPath, makePath } from "@zoonk/core/teams/path/make-path";
import { sayAway } from "@zoonk/core/teams/people/say-away";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type Input, changeFor, changeOwnFor } from "./change-for";

export async function makePathAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof makePath>>,
) {
  return changeFor(makePath, company, input);
}

export async function changePathAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changePath>>,
) {
  return changeFor(changePath, company, input);
}

export async function dropPathAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof dropPath>>,
) {
  return changeFor(dropPath, company, input);
}

export async function givePathAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof givePath>>,
) {
  return changeFor(givePath, company, input);
}

export async function stopPathAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof stopPath>>,
) {
  return changeFor(stopPath, company, input);
}

export async function changeBuddyAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changeBuddy>>,
) {
  return changeFor(changeBuddy, company, input);
}

export async function sayAwayAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof sayAway>>,
) {
  return changeFor(sayAway, company, input);
}

type Answering = { answer: "notYet" | "yes"; workId: string };

export async function answerForNewPersonAction(
  company: Unchecked<string>,
  input: Unchecked<Answering>,
): Promise<TeamsAnswer<{ isDone: boolean }>> {
  return changeOwnFor(answerForNewPerson, company, input);
}

export async function answerForWhoTheyLeadAction(
  company: Unchecked<string>,
  input: Unchecked<Answering>,
) {
  return changeFor(answerForWhoTheyLead, company, input);
}
