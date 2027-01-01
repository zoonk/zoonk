import "server-only";
import { type TransactionClient, asc, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { type SystemDb, systemDb } from "../access/system-db";
import { notThere, refuse } from "../access/teams-answer";
import { type GivenTo } from "../giving/_utils/give-contract";
import { checkTargets } from "../giving/_utils/reach-people";
import { checkPlan } from "../giving/give";
import { oweMessage } from "../messages/owe-message";
import { byName } from "../people/_utils/by-name";
import { readToday } from "../people/_utils/read-today";
import { giveMissing } from "../work/give-missing";
import { askForLaws } from "../writing/ask-for-law";
import { checkThings } from "./_utils/check-things";
import { readRows } from "./_utils/month-rows";
import {
  type Giving,
  bringUpToDate,
  findWhoIsInIt,
  giveRows,
  readGivings,
  saveRows,
} from "./_utils/path-givings";
import { isPicked, listLearned } from "./path-contract";

const MAX_GROUPS = 200;

const pathToSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("everyone") }),
  z.strictObject({
    groupIds: z.array(uuidSchema()).min(1).max(MAX_GROUPS),
    kind: z.literal("groups"),
  }),
  z.strictObject({ day: z.iso.date(), kind: z.literal("person"), personId: uuidSchema() }),
]);

type PathTo = z.output<typeof pathToSchema>;

function toTargets(to: PathTo): GivenTo {
  if (to.kind === "everyone") {
    return to;
  }

  return to.kind === "groups"
    ? { groupIds: to.groupIds, kind: "some", personIds: [] }
    : { groupIds: [], kind: "some", personIds: [to.personId] };
}

function toGivings(
  to: PathTo,
  { givenById, now: createdAt }: { givenById: string; now: Date },
): Giving[] {
  const giving = {
    createdAt,
    forEveryone: false,
    from: null,
    givenById,
    groupIds: [],
    personIds: [],
    whoeverJoins: true,
  };

  if (to.kind === "person") {
    return [{ ...giving, from: to.day, personIds: [to.personId], whoeverJoins: false }];
  }

  return to.kind === "everyone"
    ? [{ ...giving, forEveryone: true }]
    : [...new Set(to.groupIds)].map((groupId) => ({ ...giving, groupIds: [groupId] }));
}

/** Whoever of them doesn't get it yet, or null when they all do. */
function findWhoLacksIt(givings: readonly { giving: Giving }[], to: PathTo): PathTo | null {
  if (to.kind === "person") {
    return to;
  }

  const live = givings.map(({ giving }) => giving).filter(({ whoeverJoins }) => whoeverJoins);

  if (live.some(({ forEveryone }) => forEveryone)) {
    return null;
  }

  if (to.kind === "everyone") {
    return to;
  }

  const have = new Set(live.flatMap(({ groupIds }) => groupIds));
  const groupIds = to.groupIds.filter((id) => !have.has(id));
  return groupIds.length > 0 ? { groupIds, kind: "groups" } : null;
}

async function prepareWhoIsComing(
  tx: TransactionClient,
  {
    now,
    organizationId,
    to,
    today,
  }: { now: Date; organizationId: string; to: PathTo; today: Date },
): Promise<void> {
  const people = await systemDb(tx, organizationId).query.teamsPeople.findMany({
    columns: { id: true },
    orderBy: (row) => [asc(row.firstDay), asc(row.id)],
    where: {
      approvedAt: { isNotNull: true },
      firstDay: { gt: today },
      leftOn: { isNull: true },
      ...(to.kind === "groups" && { groups: { groupId: { in: [...to.groupIds] } } }),
    },
  });

  await bringUpToDate(tx, { now, organizationId, personIds: people.map(({ id }) => id) });
}

async function readNames(db: SystemDb, to: PathTo): Promise<string[]> {
  if (to.kind === "everyone") {
    return [];
  }

  const found =
    to.kind === "groups"
      ? await db.query.teamsGroups.findMany({
          columns: { name: true },
          where: { id: { in: [...to.groupIds] } },
        })
      : await db.query.teamsPeople.findMany({
          columns: { name: true },
          where: { id: to.personId },
        });

  return found.toSorted(byName).map(({ name }) => name);
}

async function findPath(people: PeopleDb, id: string) {
  const path = await people.query.teamsPaths.findFirst({ where: { id } });
  return path ?? notThere();
}

export const givePath = defineTeamsChange({
  input: z.strictObject({ pathId: uuidSchema(), to: pathToSchema }),
  name: "givePath",
  needs: "leads",
  output: z.object({ pathId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db: people, now, tx }, { pathId, to: asked }) => {
    const { organizationId, personId: givenById, userId } = actor;
    const path = await findPath(people, pathId);

    await checkTargets({ actor, db: people }, toTargets(asked));
    await checkPlan({ db: people, organizationId, tx });

    const db = systemDb(tx, organizationId);
    const rows = readRows(path);
    const picked = rows.map(({ thing }) => thing).filter((thing) => isPicked(thing));

    if (picked.length === 0) {
      return refuse("nothingPicked");
    }

    await checkThings({ db: people, organizationId, tx }, picked);

    const { today } = await readToday(db, now);

    const [givings, inIt] = await Promise.all([
      readGivings(db, path),
      findWhoIsInIt(db, { pathId, today }),
    ]);

    const to = findWhoLacksIt(givings, asked);

    if (!to || (to.kind === "person" && inIt.includes(to.personId))) {
      return refuse("givenAlready");
    }

    if (to.kind === "person" && to.day < toIsoDay(today)) {
      return refuse("dayPassed");
    }

    await saveRows(db, {
      path,
      rows: await giveRows(db, { givings: toGivings(to, { givenById, now }), pathId, rows }),
    });

    if (to.kind === "person") {
      const works = await giveMissing(tx, { now, organizationId, personIds: [to.personId] });

      if (works.length > 0 && to.personId !== givenById) {
        await oweMessage(tx, { about: pathId, kind: "firstMonth", personId: to.personId });
      }
    } else {
      await prepareWhoIsComing(tx, { now, organizationId, to, today });
    }

    await askForLaws(tx, { now, organizationId, trainingIds: listLearned(picked), userId });

    return {
      aboutId: pathId,
      after: { title: path.title, to: await readNames(db, to) },
      before: null,
      output: { pathId },
    };
  },
  tool: false,
});

const stopSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("everyone") }),
  z.strictObject({ groupId: uuidSchema(), kind: z.literal("group") }),
  z.strictObject({ kind: z.literal("person"), personId: uuidSchema() }),
]);

function isFrom(
  { forEveryone, groupIds, personIds, whoeverJoins }: Giving,
  from: z.output<typeof stopSchema>,
): boolean {
  if (from.kind === "person") {
    return personIds.includes(from.personId);
  }

  return whoeverJoins && (from.kind === "everyone" ? forEveryone : groupIds.includes(from.groupId));
}

/** Whoever is in it goes on to its end. Taken back from one person, what they haven't started leaves them. */
export const stopPath = defineTeamsChange({
  input: z.strictObject({ from: stopSchema, pathId: uuidSchema() }),
  name: "stopPath",
  needs: "leads",
  output: z.object({ pathId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db: people, now, tx }, { from, pathId }) => {
    const { organizationId } = actor;
    const path = await findPath(people, pathId);

    await checkTargets(
      { actor, db: people },
      from.kind === "everyone"
        ? from
        : {
            groupIds: from.kind === "group" ? [from.groupId] : [],
            kind: "some",
            personIds: from.kind === "person" ? [from.personId] : [],
          },
    );

    const db = systemDb(tx, organizationId);

    const givings = await readGivings(db, path);

    const ids = givings
      .filter(({ giving }) => isFrom(giving, from))
      .flatMap(({ assignmentOf }) => [...assignmentOf.values()].map(({ id }) => id));

    // Holds the month, so a row somebody adds at once isn't given on.
    await saveRows(db, { path, rows: readRows(path) });

    await db
      .update(tables.teamsAssignments)
      .set(from.kind === "person" ? { stoppedAt: now } : { whoeverJoins: false })
      .where(matching.teamsAssignments({ id: { in: [...ids] } }));

    if (from.kind === "person") {
      await bringUpToDate(tx, { now, organizationId, personIds: [from.personId] });
    }

    return {
      aboutId: pathId,
      after: { stopped: true },
      before: { title: path.title },
      output: { pathId },
    };
  },
  tool: false,
});
