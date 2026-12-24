"use server";

import { changeTeams, readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { give } from "@zoonk/core/teams/giving/give";
import { listGiveable } from "@zoonk/core/teams/giving/list-giveable";
import { listTargets, previewGiving } from "@zoonk/core/teams/giving/preview-giving";
import { stopGiving } from "@zoonk/core/teams/giving/stop-giving";
import { makeJoinLink } from "@zoonk/core/teams/joining/join-links";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const INVALID = { message: "Not what this takes", status: "invalid" } as const;

/** How many people one link for a group chat lets in. Whoever runs the company still says yes to each. */
const LINK_PEOPLE = 200;

const companySchema = z.object({ company: z.string() });
const givingSchema = companySchema.extend({ input: give.input });
const previewSchema = companySchema.extend({ input: previewGiving.input });
const stoppingSchema = companySchema.extend({ input: stopGiving.input });

export type GiveChoices = {
  targets: z.output<typeof listTargets.output>;
  things: z.output<typeof listGiveable.output>;
};

/** What this person may give, and to whom, as the sheet opens. */
export async function openGiveAction(
  sent: Unchecked<z.input<typeof companySchema>>,
): Promise<TeamsAnswer<GiveChoices>> {
  const { data } = companySchema.safeParse(sent);

  if (!data) {
    return INVALID;
  }

  const asked = { company: data.company, input: {} };

  const [targets, things] = await Promise.all([
    readTeams(listTargets, asked),
    readTeams(listGiveable, asked),
  ]);

  if (targets.status !== "ready") {
    return targets;
  }

  return things.status === "ready"
    ? { data: { targets: targets.data, things: things.data }, status: "ready" }
    : things;
}

export async function previewGivingAction(
  sent: Unchecked<z.input<typeof previewSchema>>,
): Promise<TeamsAnswer<z.output<typeof previewGiving.output>>> {
  const { data } = previewSchema.safeParse(sent);
  return data ? readTeams(previewGiving, data) : INVALID;
}

export async function giveAction(
  sent: Unchecked<z.input<typeof givingSchema>>,
): Promise<TeamsAnswer<z.output<typeof give.output>>> {
  const { data } = givingSchema.safeParse(sent);
  return data ? changeTeams(give, data) : INVALID;
}

/** Gives it to a team, or to everybody, from now on, and answers with a link that brings people in. */
export async function giveByLinkAction(
  sent: Unchecked<z.input<typeof givingSchema>>,
): Promise<TeamsAnswer<{ endsAt: Date; path: string }>> {
  const { data } = givingSchema.safeParse(sent);

  if (!data) {
    return INVALID;
  }

  const { company, input } = data;
  const given = await changeTeams(give, { company, input: { ...input, whoeverJoins: true } });

  if (given.status !== "ready") {
    return given;
  }

  const [groupId] = input.to.kind === "some" ? input.to.groupIds : [];
  return changeTeams(makeJoinLink, { company, input: { groupId, maxPeople: LINK_PEOPLE } });
}

export async function stopGivingAction(
  sent: Unchecked<z.input<typeof stoppingSchema>>,
): Promise<TeamsAnswer<z.output<typeof stopGiving.output>>> {
  const { data } = stoppingSchema.safeParse(sent);
  return data ? changeTeams(stopGiving, data) : INVALID;
}
