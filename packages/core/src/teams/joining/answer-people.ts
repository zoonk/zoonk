import { type Filter, asc, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { refuse } from "../access/teams-answer";
import { oweMessages, sendSoon } from "../messages/owe-message";
import { type OpenedStay, openStays } from "../people/stays";

const MOST_AT_ONCE = 100;

const personIdsSchema = z.array(uuidSchema()).min(1).max(MOST_AT_ONCE);

export const listWaitingPeople = defineTeamsRead({
  input: z.strictObject({}),
  name: "listWaitingPeople",
  needs: "leads",
  output: z.array(
    z.object({
      askedAt: z.date(),
      /** The one they logged in with. They typed the name. */
      email: z.string(),
      group: z.string().nullable(),
      id: uuidSchema(),
      name: z.string(),
    }),
  ),
  reach: "people",
  run: async ({ db }) => {
    const waiting = await db.query.teamsPeople.findMany({
      limit: MOST_AT_ONCE,
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where: { approvedAt: { isNull: true }, leftOn: { isNull: true } },
      with: {
        groups: {
          limit: 1,
          orderBy: (row) => [asc(row.groupId), asc(row.personId)],
          with: { group: { columns: { name: true } } },
        },
      },
    });

    return waiting.map(({ createdAt, email, groups, id, name }) => ({
      askedAt: createdAt,
      email,
      group: groups[0]?.group.name ?? null,
      id,
      name,
    }));
  },
  tool: false,
});

const WAITS = {
  approvedAt: { isNull: true },
  leftOn: { isNull: true },
} satisfies Filter<"teamsPeople">;

export const approvePeople = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({ personIds: personIdsSchema }),
  name: "approvePeople",
  needs: "leads",
  output: z.object({ in: z.int().nonnegative(), needsPlan: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { personIds }) => {
    const approved = await db
      .update(tables.teamsPeople)
      .set({ approvedAt: now })
      .where(matching.teamsPeople({ ...WAITS, id: { in: [...personIds] } }))
      .returning();

    if (approved.length === 0) {
      return refuse("answered");
    }

    const opened = await openStays(tx, {
      now,
      organizationId: actor.organizationId,
      personIds: approved.map(({ id }) => id),
    });

    const listBy = (status: OpenedStay) => approved.filter(({ id }) => opened.get(id) === status);
    const inside = listBy("opened");

    await oweMessages(tx, {
      about: actor.personId,
      kind: "approved",
      personIds: inside.map(({ id }) => id),
    });

    await sendSoon(tx, actor);

    return {
      aboutId: approved.length === 1 ? approved[0]?.id : null,
      after: { names: approved.map(({ name }) => name) },
      before: null,
      output: { in: inside.length, needsPlan: listBy("needsPlan").length },
    };
  },
  tool: false,
});

export const declinePeople = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({ personIds: personIdsSchema }),
  name: "declinePeople",
  needs: "leads",
  output: z.object({ declined: z.int().nonnegative() }),
  reach: "people",
  run: async ({ db }, { personIds }) => {
    const where = { ...WAITS, id: { in: [...personIds] } } satisfies Filter<"teamsPeople">;

    const asked = await db.query.teamsPeople.findMany({ columns: { name: true }, where });

    if (asked.length === 0) {
      return refuse("answered");
    }

    const count =
      (await db.delete(tables.teamsPeople).where(matching.teamsPeople(where))).rowCount ?? 0;

    return {
      after: null,
      before: { names: asked.map(({ name }) => name) },
      output: { declined: count },
    };
  },
  tool: false,
});
