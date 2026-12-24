"use server";

import { changeTeams, readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { give } from "@zoonk/core/teams/giving/give";
import { listGiveable } from "@zoonk/core/teams/giving/list-giveable";
import { listTargets, previewGiving } from "@zoonk/core/teams/giving/preview-giving";
import { sendToChat } from "@zoonk/core/teams/giving/send-to-chat";
import { makeJoinLink } from "@zoonk/core/teams/joining/join-links";
import { seeWritingCost } from "@zoonk/core/teams/trainings/see-writing-cost";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const INVALID = { message: "Not what this takes", status: "invalid" } as const;

/** How many people one link for a group chat lets in. Whoever runs the company still says yes to each. */
const LINK_PEOPLE = 200;

const companySchema = z.object({ company: z.string() });
const givingSchema = companySchema.extend({ input: give.input });

const sendingSchema = companySchema.extend({ input: sendToChat.input });
const previewSchema = companySchema.extend({ input: previewGiving.input });

export type GiveChoices = {
  /** What writing costs, for whoever may have it done. */
  cost: z.output<typeof seeWritingCost.output> | null;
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

  const [targets, things, cost] = await Promise.all([
    readTeams(listTargets, asked),
    readTeams(listGiveable, asked),
    readTeams(seeWritingCost, asked),
  ]);

  if (targets.status !== "ready") {
    return targets;
  }

  return things.status === "ready"
    ? {
        data: {
          cost: cost.status === "ready" ? cost.data : null,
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

export async function sendToChatAction(
  sent: Unchecked<z.input<typeof sendingSchema>>,
): Promise<TeamsAnswer<z.output<typeof sendToChat.output>>> {
  const { data } = sendingSchema.safeParse(sent);
  return data ? changeTeams(sendToChat, data) : INVALID;
}
