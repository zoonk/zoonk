import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { digestToken, newToken } from "./tokens";

const LINK_DAYS = 7;
const MOST_PEOPLE = 5000;

function runsIt(role: string): boolean {
  return role === "runs" || role === "owns";
}

/** A link for a group chat. Its code is told once, here, and only its digest is kept. */
export const makeJoinLink = defineTeamsChange({
  input: z.strictObject({
    groupId: uuidSchema().optional(),
    maxPeople: z.int().min(1).max(MOST_PEOPLE),
  }),
  name: "makeJoinLink",
  needs: "leads",
  output: z.object({ endsAt: z.date(), id: uuidSchema(), path: z.string() }),
  reach: "company",
  run: async ({ actor, db, now }, { groupId, maxPeople }) => {
    if (!runsIt(actor.role) && !(groupId && actor.leads.includes(groupId))) {
      return groupId ? notThere() : refuse("teamNeeded");
    }

    const group = groupId ? await db.teamsGroup.findFirst({ where: { id: groupId } }) : null;

    if (groupId && !group) {
      return notThere();
    }

    const token = newToken();

    const link = await db.teamsLink.create({
      data: {
        digest: digestToken(token),
        endsAt: new Date(now.getTime() + LINK_DAYS * MS_PER_DAY),
        groupId,
        kind: "join",
        madeById: actor.personId,
        maxPeople,
      },
    });

    return {
      aboutId: link.id,
      after: { group: group?.name ?? null, maxPeople },
      before: null,
      output: { endsAt: link.endsAt, id: link.id, path: `/j/${token}` },
    };
  },
  tool: false,
});

/** Links people can still join with. */
export const listJoinLinks = defineTeamsRead({
  input: z.strictObject({}),
  name: "listJoinLinks",
  needs: "runs",
  output: z.array(
    z.object({
      endsAt: z.date(),
      group: z.string().nullable(),
      id: uuidSchema(),
      joined: z.int().nonnegative(),
      madeBy: z.string().nullable(),
      maxPeople: z.int().nullable(),
    }),
  ),
  reach: "company",
  run: async ({ db, now }) => {
    const links = await db.teamsLink.findMany({
      include: {
        _count: { select: { brought: { where: { leftOn: null } } } },
        group: { select: { name: true } },
        madeBy: { select: { id: true, name: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      where: { endsAt: { gt: now }, kind: "join", stoppedAt: null },
    });

    return links.map(({ _count, endsAt, group, id, madeBy, maxPeople }) => ({
      endsAt,
      group: group?.name ?? null,
      id,
      joined: _count.brought,
      madeBy: madeBy?.name ?? null,
      maxPeople,
    }));
  },
  tool: false,
});

export const stopJoinLink = defineTeamsChange({
  input: z.strictObject({ linkId: uuidSchema() }),
  name: "stopJoinLink",
  needs: "runs",
  output: z.object({ id: uuidSchema() }),
  reach: "company",
  run: async ({ db, now }, { linkId }) => {
    const { count } = await db.teamsLink.updateMany({
      data: { stoppedAt: now },
      where: { id: linkId, kind: "join", stoppedAt: null },
    });

    return count === 0
      ? refuse("stopped")
      : { aboutId: linkId, after: null, before: null, output: { id: linkId } };
  },
  tool: false,
});
