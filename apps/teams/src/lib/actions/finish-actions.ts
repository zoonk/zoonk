"use server";

import { changeOwn } from "@zoonk/core/teams/access/run-own-capability";
import { signPolicy } from "@zoonk/core/teams/required/finish-mine";
import { answerQuestionToMe, askAboutTraining } from "@zoonk/core/teams/required/questions";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const INVALID = { message: "Not what this takes", status: "invalid" } as const;

const signSchema = z.object({ company: z.string(), input: signPolicy.input });
const askSchema = z.object({ company: z.string(), input: askAboutTraining.input });
const answerSchema = z.object({ company: z.string(), input: answerQuestionToMe.input });

export async function signPolicyAction(sent: Unchecked<z.input<typeof signSchema>>) {
  const { data } = signSchema.safeParse(sent);
  return data ? changeOwn(signPolicy, data) : INVALID;
}

export async function askAboutTrainingAction(sent: Unchecked<z.input<typeof askSchema>>) {
  const { data } = askSchema.safeParse(sent);
  return data ? changeOwn(askAboutTraining, data) : INVALID;
}

export async function answerQuestionAction(sent: Unchecked<z.input<typeof answerSchema>>) {
  const { data } = answerSchema.safeParse(sent);
  return data ? changeOwn(answerQuestionToMe, data) : INVALID;
}
