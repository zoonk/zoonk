"use server";

import { sayWordsRead, signPolicy } from "@zoonk/core/teams/required/finish-mine";
import { answerQuestionToMe, askAboutTraining } from "@zoonk/core/teams/required/questions";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type Sent, changeOwnSent } from "./change-for";

export async function signPolicyAction(sent: Unchecked<Sent<typeof signPolicy>>) {
  return changeOwnSent(signPolicy, sent);
}

export async function sayWordsReadAction(sent: Unchecked<Sent<typeof sayWordsRead>>) {
  return changeOwnSent(sayWordsRead, sent);
}

export async function askAboutTrainingAction(sent: Unchecked<Sent<typeof askAboutTraining>>) {
  return changeOwnSent(askAboutTraining, sent);
}

export async function answerQuestionAction(sent: Unchecked<Sent<typeof answerQuestionToMe>>) {
  return changeOwnSent(answerQuestionToMe, sent);
}
