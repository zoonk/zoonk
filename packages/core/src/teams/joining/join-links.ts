import { desc } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { holdsNeed } from "../access/teams-actor";
import { notThere, refuse } from "../access/teams-answer";
import { makeLink, stopLink } from "./_utils/links";

const LINK_DAYS = 7;
const MOST_PEOPLE = 5000;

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
    if (!holdsNeed(actor, "runs") && !(groupId && actor.leads.includes(groupId))) {
      return groupId ? notThere() : refuse("teamNeeded");
    }

    const group = groupId ? await db.query.teamsGroups.findFirst({ where: { id: groupId } }) : null;

    if (groupId && !group) {
      return notThere();
    }

    const { endsAt, id, token } = await makeLink(db, {
      days: LINK_DAYS,
      groupId,
      kind: "join",
      madeById: actor.personId,
      maxPeople,
      now,
    });

    return {
      aboutId: id,
      after: { group: group?.name ?? null, maxPeople },
      before: null,
      output: { endsAt, id, path: `/j/${token}` },
    };
  },
  tool: false,
});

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
    const links = await db.query.teamsLinks.findMany({
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: { endsAt: { gt: now }, kind: "join", stoppedAt: { isNull: true } },
      with: {
        brought: { columns: { id: true }, where: { leftOn: { isNull: true } } },
        group: { columns: { name: true } },
        madeBy: { columns: { id: true, name: true } },
      },
    });

    return links.map(({ brought, endsAt, group, id, madeBy, maxPeople }) => ({
      endsAt,
      group: group?.name ?? null,
      id,
      joined: brought.length,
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
  run: ({ db, now }, { linkId }) => stopLink(db, { kind: "join", linkId, now }),
  tool: false,
});
