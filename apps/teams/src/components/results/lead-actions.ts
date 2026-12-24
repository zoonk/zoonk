"use server";

import { changeTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { sayStillRight } from "@zoonk/core/teams/results/say-still-right";
import { openPerson } from "@zoonk/core/teams/results/see-person";
import { writeToPeople } from "@zoonk/core/teams/results/write-to-people";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const INVALID = { message: "Not what this takes", status: "invalid" } as const;

const writingSchema = z.object({ company: z.string(), input: writeToPeople.input });
const rightSchema = z.object({ company: z.string(), input: sayStillRight.input });
const openingSchema = z.object({ company: z.string(), input: openPerson.input });

export async function writeToPeopleAction(
  sent: Unchecked<z.input<typeof writingSchema>>,
): Promise<TeamsAnswer<{ people: number }>> {
  const { data } = writingSchema.safeParse(sent);
  return data ? changeTeams(writeToPeople, data) : INVALID;
}

export async function openPersonAction(
  sent: Unchecked<z.input<typeof openingSchema>>,
): Promise<TeamsAnswer<{ personId: string }>> {
  const { data } = openingSchema.safeParse(sent);
  return data ? changeTeams(openPerson, data) : INVALID;
}

export async function sayStillRightAction(
  sent: Unchecked<z.input<typeof rightSchema>>,
): Promise<TeamsAnswer<{ askAgainOn: Date }>> {
  const { data } = rightSchema.safeParse(sent);
  return data ? changeTeams(sayStillRight, data) : INVALID;
}
