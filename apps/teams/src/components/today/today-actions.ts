"use server";

import { changeOwn } from "@zoonk/core/teams/access/run-own-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { countAlone } from "@zoonk/core/teams/lessons/count-alone";
import { seeAnswer, startLanguage, tickWork } from "@zoonk/core/teams/today/do-it";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const INVALID = { message: "Not what this takes", status: "invalid" } as const;

const workSchema = z.object({ company: z.string(), workId: z.string() });
const givenSchema = z.object({ company: z.string(), givenId: z.string() });

const answerSchema = z.object({
  company: z.string(),
  id: z.string(),
  kind: z.enum(["note", "practice"]),
});

export async function tickWorkAction(
  sent: Unchecked<z.input<typeof workSchema>>,
): Promise<TeamsAnswer<{ isDone: boolean }>> {
  const { data } = workSchema.safeParse(sent);

  return data
    ? changeOwn(tickWork, { company: data.company, input: { workId: data.workId } })
    : INVALID;
}

export async function startLanguageAction(
  sent: Unchecked<z.input<typeof workSchema>>,
): Promise<TeamsAnswer<{ language: string }>> {
  const { data } = workSchema.safeParse(sent);

  return data
    ? changeOwn(startLanguage, { company: data.company, input: { workId: data.workId } })
    : INVALID;
}

export async function countAloneAction(
  sent: Unchecked<z.input<typeof givenSchema>>,
): Promise<TeamsAnswer<{ isDone: boolean }>> {
  const { data } = givenSchema.safeParse(sent);

  return data
    ? changeOwn(countAlone, { company: data.company, input: { givenId: data.givenId } })
    : INVALID;
}

export async function seeAnswerAction(
  sent: Unchecked<z.input<typeof answerSchema>>,
): Promise<TeamsAnswer<{ isSeen: boolean }>> {
  const { data } = answerSchema.safeParse(sent);

  return data
    ? changeOwn(seeAnswer, { company: data.company, input: { id: data.id, kind: data.kind } })
    : INVALID;
}
