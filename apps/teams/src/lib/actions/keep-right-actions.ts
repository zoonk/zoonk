"use server";

import { type PreviewAnswer } from "@zoonk/core/brands/courses/lesson-preview";
import { changeTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { askForFix } from "@zoonk/core/teams/results/ask-for-fix";
import { checkLessonToKeep } from "@zoonk/core/teams/results/keep-right";
import { sayStillRight } from "@zoonk/core/teams/results/say-still-right";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const rightSchema = z.object({ company: z.string(), input: sayStillRight.input });
const fixSchema = z.object({ company: z.string(), input: askForFix.input });
const keptSchema = z.object({ company: z.string(), trainingId: z.string() });

export async function sayStillRightAction(
  sent: Unchecked<z.input<typeof rightSchema>>,
): Promise<TeamsAnswer<{ askAgainOn: Date }>> {
  const { data } = rightSchema.safeParse(sent);

  return data
    ? changeTeams(sayStillRight, data)
    : { message: "Not what this takes", status: "invalid" };
}

/** For whoever keeps a course and can't change it: what they write reaches somebody who can. */
export async function askForFixAction(
  sent: Unchecked<z.input<typeof fixSchema>>,
): Promise<TeamsAnswer<{ to: string }>> {
  const { data } = fixSchema.safeParse(sent);

  return data
    ? changeTeams(askForFix, data)
    : { message: "Not what this takes", status: "invalid" };
}

/** Bound to the course by the page that opens one of its lessons. Core reads again who may. */
export async function checkKeptAnswerAction(
  kept: Unchecked<z.input<typeof keptSchema>>,
  answer: Unchecked<PreviewAnswer>,
) {
  const { data } = keptSchema.safeParse(kept);
  return data ? checkLessonToKeep({ ...data, answer }) : ({ status: "invalid" } as const);
}
