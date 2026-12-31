"use server";

import { readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { listPictures } from "@zoonk/core/teams/pictures/list-pictures";
import { listProgress } from "@zoonk/core/teams/results/list-progress";
import { listToRemind } from "@zoonk/core/teams/results/list-to-remind";
import { seeWritten } from "@zoonk/core/teams/results/see-written";
import { listPoints } from "@zoonk/core/teams/trainings/list-points";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";
import { INVALID, sentTo } from "./change-for";

const askedSchema = sentTo(listProgress);

/** The next people of a list somebody scrolls or searches, which never goes in an address. */
export async function listProgressAction(
  sent: Unchecked<z.input<typeof askedSchema>>,
): Promise<TeamsAnswer<z.output<typeof listProgress.output>>> {
  const { data } = askedSchema.safeParse(sent);
  return data ? readTeams(listProgress, data) : INVALID;
}

const remindSchema = sentTo(listToRemind);

/** Whoever it's for by name, with what each was sent about it already. */
export async function openReminderAction(
  sent: Unchecked<z.input<typeof remindSchema>>,
): Promise<
  TeamsAnswer<z.output<typeof listToRemind.output> & { wrote: z.output<typeof seeWritten.output> }>
> {
  const { data } = remindSchema.safeParse(sent);

  if (!data) {
    return INVALID;
  }

  const { company, input } = data;

  const [listed, wrote] = await Promise.all([
    readTeams(listToRemind, data),
    readTeams(seeWritten, { company, input: { id: input.trainingId, kind: "training" } }),
  ]);

  return listed.status === "ready"
    ? {
        data: { ...listed.data, wrote: wrote.status === "ready" ? wrote.data : [] },
        status: "ready",
      }
    : listed;
}

export async function listPicturesAction(
  company: Unchecked<string>,
): Promise<TeamsAnswer<z.output<typeof listPictures.output>>> {
  return typeof company === "string" ? readTeams(listPictures, { company, input: {} }) : INVALID;
}

export async function listPointsAction(
  company: Unchecked<string>,
  trainingId: Unchecked<string>,
): Promise<TeamsAnswer<z.output<typeof listPoints.output>>> {
  const { data: input } = listPoints.input.safeParse({ trainingId });

  return typeof company === "string" && input
    ? readTeams(listPoints, { company, input })
    : INVALID;
}
