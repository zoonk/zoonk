import "server-only";
import { tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { type TeamsActor } from "../access/teams-actor";
import { refuse } from "../access/teams-answer";
import {
  LISTED,
  findListed,
  listedEntrySchema,
  toListedEntry,
} from "../joining/_utils/find-listed";
import { joinEntries, pickName } from "../joining/_utils/join-entries";
import { findSameEntries } from "../joining/_utils/same-entry";
import { sayApart } from "../joining/_utils/say-apart";
import { byName } from "./_utils/by-name";
import { WORKS_THERE, findPeopleByName } from "./_utils/find-by-name";
import { findToChange } from "./_utils/find-to-change";

const MAX_SEARCH = 80;
const MOST_FOUND = 50;

const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

/** Who has an account, and who on the list has none. */
const pairSchema = z.strictObject({ listedId: uuidSchema(), personId: uuidSchema() });

/**
 * Somebody who came by a link and has a name like one still on the list with nobody behind it, for whoever let them
 * in without saying which they are. One on a list already is who the list says.
 */
export const listSamePeople = defineTeamsRead({
  input: z.strictObject({ personId: uuidSchema().optional() }),
  name: "listSamePeople",
  needs: "runs",
  output: z.array(z.object({ listed: listedEntrySchema, person: namedSchema })),
  reach: "people",
  run: async ({ actor, db }, { personId }) => {
    const [came, listed] = await Promise.all([
      db.query.teamsPeople.findMany({
        where: {
          ...WORKS_THERE,
          importId: { isNull: true },
          userId: { isNotNull: true },
          ...(actor.role !== "owns" && { role: { ne: "owns" } }),
        },
      }),
      findListed(db, { actor }),
    ]);

    const same = findSameEntries(came, listed);

    return came
      .toSorted(byName)
      .flatMap(({ id, name }) =>
        (same.get(id) ?? []).map((entry) => ({
          listed: toListedEntry(actor, entry),
          person: { id, name },
        })),
      )
      .filter(
        ({ listed: { id }, person }) => !personId || personId === id || personId === person.id,
      );
  },
  tool: false,
});

/** Everybody somebody may turn out to be, whatever their name: whoever has no account for one who has, and back. */
export const findOtherEntries = defineTeamsRead({
  input: z.strictObject({
    personId: uuidSchema(),
    search: z.string().trim().max(MAX_SEARCH).optional(),
  }),
  name: "findOtherEntries",
  needs: "runs",
  output: z.array(namedSchema),
  reach: "people",
  run: async ({ actor, db }, { personId, search }) => {
    const person = await findToChange(db, { actor, personId });

    const others = person.userId
      ? await findListed(db, { actor })
      : await db.query.teamsPeople.findMany({
          columns: { id: true, name: true },
          where: {
            ...WORKS_THERE,
            userId: { isNotNull: true },
            ...(actor.role !== "owns" && { role: { ne: "owns" } }),
          },
        });

    const named = search ? new Set((await findPeopleByName(db, search)).map(({ id }) => id)) : null;

    return others
      .filter(({ id }) => !named || named.has(id))
      .toSorted(byName)
      .slice(0, MOST_FOUND)
      .map(({ id, name }) => ({ id, name }));
  },
  tool: false,
});

/** On the list and paid for already, and a link is their only way in. */
export const countWhoNeedsLink = defineTeamsRead({
  input: z.strictObject({}),
  name: "countWhoNeedsLink",
  needs: "runs",
  output: z.object({ people: z.int().nonnegative() }),
  reach: "people",
  run: async ({ db }) => ({
    people: await db.$count(
      tables.teamsPeople,
      matching.teamsPeople({ ...LISTED, email: { isNull: true } }),
    ),
  }),
  tool: false,
});

async function findPair(
  db: PeopleDb,
  { actor, listedId, personId }: { actor: TeamsActor; listedId: string; personId: string },
) {
  const [mine] = await Promise.all([
    findToChange(db, { actor, personId }),
    findToChange(db, { actor, personId: listedId }),
  ]);

  const [listed] = await findListed(db, { actor, where: { id: listedId } });

  // Somebody logged in as them since, so they're two.
  return listed && mine.approvedAt && mine.userId
    ? { listed, mine, userId: mine.userId }
    : refuse("areTwo");
}

/** Two entries that were one person all along. What each was given stays, and a day both were there counts once. */
export const joinPeople = defineTeamsChange({
  changesPeople: true,
  input: pairSchema,
  name: "joinPeople",
  needs: "runs",
  output: z.object({ personId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, pair) => {
    const { listed, mine, userId } = await findPair(db, { actor, ...pair });
    const { organizationId } = actor;

    await joinEntries(tx, { invited: listed, mine, now, organizationId, userId });

    return {
      aboutId: mine.id,
      after: { name: pickName({ invited: listed, mine }) },
      before: { names: [mine.name, listed.name] },
      output: { personId: mine.id },
    };
  },
  tool: false,
});

export const tellPeopleApart = defineTeamsChange({
  input: pairSchema,
  name: "tellPeopleApart",
  needs: "runs",
  output: z.object({ personId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db }, pair) => {
    const { listed, mine } = await findPair(db, { actor, ...pair });
    await sayApart(db, { listedIds: [listed.id], person: mine });

    return {
      aboutId: mine.id,
      after: { names: [mine.name, listed.name] },
      before: null,
      output: { personId: mine.id },
    };
  },
  tool: false,
});
