"use server";

import { INVALID, type Sent, changeSent, sentTo } from "@/lib/actions/change-for";
import { changeTeams, readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { give } from "@zoonk/core/teams/giving/give";
import { listGiveable } from "@zoonk/core/teams/giving/list-giveable";
import { listTargets, previewGiving } from "@zoonk/core/teams/giving/preview-giving";
import { sendToChat } from "@zoonk/core/teams/giving/send-to-chat";
import { applyPeopleList } from "@zoonk/core/teams/joining/apply-people-list";
import { addAndNamePeople, bringAndNamePeople } from "@zoonk/core/teams/joining/import-people";
import { makeJoinLink } from "@zoonk/core/teams/joining/join-links";
import { readPeopleList } from "@zoonk/core/teams/joining/people-list";
import { seeOffer } from "@zoonk/core/teams/money/see-offer";
import { seeWritingCost } from "@zoonk/core/teams/trainings/see-writing-cost";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";
import { LINK_PEOPLE } from "./giving";

const givingSchema = sentTo(give);

const previewSchema = sentTo(previewGiving);

export type GiveChoices = {
  /** What writing costs, for whoever may have it done. */
  cost: z.output<typeof seeWritingCost.output> | null;
  /** For whoever runs the company, who answers for the bill. */
  offer: z.output<typeof seeOffer.output> | null;
  targets: z.output<typeof listTargets.output>;
  things: z.output<typeof listGiveable.output>;
};

const openingSchema = z.object({ company: z.string(), personIds: z.array(z.string()).default([]) });

export async function openGiveAction(
  sent: Unchecked<z.input<typeof openingSchema>>,
): Promise<TeamsAnswer<GiveChoices>> {
  const { data } = openingSchema.safeParse(sent);

  if (!data) {
    return INVALID;
  }

  const { company, personIds } = data;
  const asked = { company, input: {} };

  const [targets, things, cost, offer] = await Promise.all([
    readTeams(listTargets, { company, input: { personIds } }),
    readTeams(listGiveable, asked),
    readTeams(seeWritingCost, asked),
    readTeams(seeOffer, asked),
  ]);

  if (targets.status !== "ready") {
    return targets;
  }

  return things.status === "ready"
    ? {
        data: {
          cost: cost.status === "ready" ? cost.data : null,
          offer: offer.status === "ready" ? offer.data : null,
          targets: targets.data,
          things: things.data,
        },
        status: "ready",
      }
    : things;
}

export async function previewGivingAction(
  sent: Unchecked<z.input<typeof previewSchema>>,
): Promise<TeamsAnswer<z.output<typeof previewGiving.output>>> {
  const { data } = previewSchema.safeParse(sent);
  return data ? readTeams(previewGiving, data) : INVALID;
}

export async function giveAction(sent: Unchecked<Sent<typeof give>>) {
  return changeSent(give, sent);
}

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

export async function sendToChatAction(sent: Unchecked<Sent<typeof sendToChat>>) {
  return changeSent(sendToChat, sent);
}

const newNamesSchema = z.object({
  company: z.string(),
  people: z.array(z.object({ email: z.string(), name: z.string() })).min(1),
});

/** Brings in whoever is typed where a course is given, and says who they are there, or asks. */
export async function bringNewAction(sent: Unchecked<z.input<typeof newNamesSchema>>) {
  const { data } = newNamesSchema.safeParse(sent);
  return data ? bringAndNamePeople(data) : INVALID;
}

const answeredSchema = sentTo(applyPeopleList);

/** The same once somebody answered who each of them is. */
export async function bringAnsweredAction(sent: Unchecked<z.input<typeof answeredSchema>>) {
  const { data } = answeredSchema.safeParse(sent);
  return data ? addAndNamePeople({ company: data.company, ...data.input }) : INVALID;
}

const listSchema = sentTo(readPeopleList);

export async function readNewAction(sent: Unchecked<z.input<typeof listSchema>>) {
  const { data } = listSchema.safeParse(sent);
  return data ? readTeams(readPeopleList, data) : INVALID;
}
