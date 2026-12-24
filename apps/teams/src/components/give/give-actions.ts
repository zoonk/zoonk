"use server";

import { changeTeams, readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { give } from "@zoonk/core/teams/giving/give";
import { listGiveable } from "@zoonk/core/teams/giving/list-giveable";
import { listTargets, previewGiving } from "@zoonk/core/teams/giving/preview-giving";
import { seeGroup } from "@zoonk/core/teams/giving/see-group";
import { stopGiving } from "@zoonk/core/teams/giving/stop-giving";
import { makeJoinLink } from "@zoonk/core/teams/joining/join-links";
import { listGroups, makeGroup } from "@zoonk/core/teams/people/groups";
import { seeWritingCost } from "@zoonk/core/teams/trainings/see-writing-cost";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";
import { type Giving } from "./giving";

const INVALID = { message: "Not what this takes", status: "invalid" } as const;

/** How many people one link for a group chat lets in. Whoever runs the company still says yes to each. */
const LINK_PEOPLE = 200;

const companySchema = z.object({ company: z.string() });
const givingSchema = companySchema.extend({ input: give.input });

const sendingSchema = companySchema.extend({
  people: makeJoinLink.input.shape.maxPeople,
  /** What the team is called when there's none yet, in the page's language. */
  teamName: z.string(),
  title: z.string(),
  what: give.input.shape.what,
});

const previewSchema = companySchema.extend({ input: previewGiving.input });
const stoppingSchema = companySchema.extend({ input: stopGiving.input });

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

/** The team a group chat becomes: the only one there is, or the first. With several, it's everybody. */
async function findChatTeam({
  company,
  name,
}: {
  company: string;
  name: string;
}): Promise<TeamsAnswer<Giving["to"]>> {
  const groups = await readTeams(listGroups, { company, input: {} });

  if (groups.status !== "ready") {
    return groups;
  }

  const [first, second] = groups.data;

  if (second) {
    return { data: { kind: "everyone" }, status: "ready" };
  }

  const team = first
    ? { data: first, status: "ready" as const }
    : await changeTeams(makeGroup, { company, input: { name } });

  return team.status === "ready"
    ? { data: { groupIds: [team.data.id], kind: "some", personIds: [] }, status: "ready" }
    : team;
}

async function hasIt({
  company,
  groupId,
  title,
}: {
  company: string;
  groupId?: string;
  title: string;
}): Promise<boolean> {
  const seen = groupId ? await readTeams(seeGroup, { company, input: { groupId } }) : null;
  return seen?.status === "ready" && seen.data.given.some((given) => given.title === title);
}

/**
 * Gives something to a group chat: whoever opens the link and is said yes to gets it. Whoever sends it isn't in
 * that team, so it counts the others. Pressed again, it's given once and there's a new link.
 */
export async function sendToChatAction(
  sent: Unchecked<z.input<typeof sendingSchema>>,
): Promise<TeamsAnswer<{ endsAt: Date; path: string }>> {
  const { data } = sendingSchema.safeParse(sent);

  if (!data) {
    return INVALID;
  }

  const { company, people, teamName, title, what } = data;
  const to = await findChatTeam({ company, name: teamName });

  if (to.status !== "ready") {
    return to;
  }

  const [groupId] = to.data.kind === "some" ? (to.data.groupIds ?? []) : [];

  if (!(await hasIt({ company, groupId, title }))) {
    const given = await changeTeams(give, {
      company,
      input: { by: null, everyMonths: null, to: to.data, what, whoeverJoins: true },
    });

    if (given.status !== "ready") {
      return given;
    }
  }

  return changeTeams(makeJoinLink, { company, input: { groupId, maxPeople: people } });
}

export async function stopGivingAction(
  sent: Unchecked<z.input<typeof stoppingSchema>>,
): Promise<TeamsAnswer<z.output<typeof stopGiving.output>>> {
  const { data } = stoppingSchema.safeParse(sent);
  return data ? changeTeams(stopGiving, data) : INVALID;
}
