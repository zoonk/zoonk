"use server";

import { type PreviewAnswer } from "@zoonk/core/brands/courses/lesson-preview";
import { askForFix } from "@zoonk/core/teams/results/ask-for-fix";
import { checkLessonToKeep } from "@zoonk/core/teams/results/keep-right";
import { sayStillRight } from "@zoonk/core/teams/results/say-still-right";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";
import { type Sent, changeSent } from "./change-for";

const keptSchema = z.object({ company: z.string(), trainingId: z.string() });

export async function sayStillRightAction(sent: Unchecked<Sent<typeof sayStillRight>>) {
  return changeSent(sayStillRight, sent);
}

export async function askForFixAction(sent: Unchecked<Sent<typeof askForFix>>) {
  return changeSent(askForFix, sent);
}

/** Bound to the course by the page that opens one of its lessons. Core reads again who may. */
export async function checkKeptAnswerAction(
  kept: Unchecked<z.input<typeof keptSchema>>,
  answer: Unchecked<PreviewAnswer>,
) {
  const { data } = keptSchema.safeParse(kept);
  return data ? checkLessonToKeep({ ...data, answer }) : ({ status: "invalid" } as const);
}
