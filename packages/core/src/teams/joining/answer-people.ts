import { type Filter, type TransactionClient, asc, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { inTurn } from "../../_utils/in-turn";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { type TeamsActor } from "../access/teams-actor";
import { refuse } from "../access/teams-answer";
import { oweMessages, sendSoon } from "../messages/owe-message";
import { type OpenedStay, openStays } from "../people/stays";
import { findListed, listedEntrySchema, toListedEntry } from "./_utils/find-listed";
import { joinEntries, pickName } from "./_utils/join-entries";
import { findSameEntries } from "./_utils/same-entry";
import { sayNobodyListed } from "./_utils/say-apart";

const MOST_AT_ONCE = 100;

const personIdsSchema = z.array(uuidSchema()).min(1).max(MOST_AT_ONCE);

export const listWaitingPeople = defineTeamsRead({
  input: z.strictObject({}),
  name: "listWaitingPeople",
  needs: "leads",
  output: z.array(
    z.object({
      askedAt: z.date(),
      group: z.string().nullable(),
      id: uuidSchema(),
      /** Whoever on the list they may be. */
      maybe: z.array(listedEntrySchema),
      name: z.string(),
    }),
  ),
  reach: "people",
  run: async ({ actor, db }) => {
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

    const same = findSameEntries(
      waiting,
      waiting.length > 0 ? await findListed(db, { actor }) : [],
    );

    return waiting.map(({ createdAt, groups, id, name }) => ({
      askedAt: createdAt,
      group: groups[0]?.group.name ?? null,
      id,
      maybe: (same.get(id) ?? []).map((entry) => toListedEntry(actor, entry)),
      name,
    }));
  },
  tool: false,
});

const WAITS = {
  approvedAt: { isNull: true },
  leftOn: { isNull: true },
} satisfies Filter<"teamsPeople">;

/** Each becomes the one on the list somebody said they are, and what the list says of them goes on. */
async function joinWithListed(
  { actor, db, now, tx }: { actor: TeamsActor; db: PeopleDb; now: Date; tx: TransactionClient },
  same: Record<string, string>,
) {
  const listedIds = Object.values(same);

  const [listed, waiting] = await Promise.all([
    findListed(db, { actor, where: { id: { in: listedIds } } }),
    db.query.teamsPeople.findMany({ where: { ...WAITS, id: { in: Object.keys(same) } } }),
  ]);

  // Somebody logged in as them since, or two are said to be the same one.
  if (listed.length !== listedIds.length || waiting.length !== listedIds.length) {
    return refuse("answered");
  }

  const joined: { name: string; opened: OpenedStay; personId: string }[] = [];

  await inTurn(waiting, async (mine) => {
    const invited = listed.find(({ id }) => id === same[mine.id]);

    if (invited && mine.userId) {
      joined.push({
        name: pickName({ invited, mine }),
        opened: await joinEntries(tx, {
          invited,
          mine,
          now,
          organizationId: actor.organizationId,
          userId: mine.userId,
        }),
        personId: invited.id,
      });
    }
  });

  return joined;
}

async function approveNew(
  { actor, db, now, tx }: { actor: TeamsActor; db: PeopleDb; now: Date; tx: TransactionClient },
  personIds: readonly string[],
) {
  const approved = await db
    .update(tables.teamsPeople)
    .set({ approvedAt: now })
    .where(matching.teamsPeople({ ...WAITS, id: { in: [...personIds] } }))
    .returning();

  const opened = await openStays(tx, {
    now,
    organizationId: actor.organizationId,
    personIds: approved.map(({ id }) => id),
  });

  return approved.map(({ id, name }) => ({
    name,
    opened: opened.get(id) ?? "notFound",
    personId: id,
  }));
}

export const approvePeople = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({
    personIds: personIdsSchema,
    /**
     * Who on the list each of them is, and null for nobody there. For one left out, the company is asked again on its
     * page of people.
     */
    same: z.record(uuidSchema(), uuidSchema().nullable()).default({}),
  }),
  name: "approvePeople",
  needs: "leads",
  output: z.object({ in: z.int().nonnegative(), needsPlan: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { personIds, same }) => {
    const given = { actor, db, now, tx };

    const isListed = (id: string) => Boolean(same[id]);
    const ownName = personIds.filter((id) => !isListed(id));

    await sayNobodyListed(db, { actor, personIds: ownName.filter((id) => same[id] === null) });

    const approved = [
      ...(await joinWithListed(
        given,
        Object.fromEntries(
          personIds.flatMap((id) => {
            const listedId = same[id];
            return listedId ? [[id, listedId] as const] : [];
          }),
        ),
      )),
      ...(await approveNew(given, ownName)),
    ];

    if (approved.length === 0) {
      return refuse("answered");
    }

    const inside = approved.filter(({ opened }) => opened === "opened");

    await oweMessages(tx, {
      about: actor.personId,
      kind: "approved",
      personIds: inside.map(({ personId }) => personId),
    });

    await sendSoon(tx, actor);

    return {
      aboutId: approved.length === 1 ? approved[0]?.personId : null,
      after: { names: approved.map(({ name }) => name) },
      before: null,
      output: {
        in: inside.length,
        needsPlan: approved.filter(({ opened }) => opened === "needsPlan").length,
      },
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
    const where = {
      approvedAt: { isNull: true },
      id: { in: [...personIds] },
      leftOn: { isNull: true },
    } satisfies Filter<"teamsPeople">;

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
