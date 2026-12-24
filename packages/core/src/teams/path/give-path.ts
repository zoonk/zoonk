import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { type SystemDb, systemDb } from "../access/system-db";
import { notThere, refuse } from "../access/teams-answer";
import { type GivenTo } from "../giving/_utils/give-contract";
import { checkTargets } from "../giving/_utils/reach-people";
import { checkPlan } from "../giving/give";
import { oweMessage } from "../messages/owe-message";
import { byName } from "../people/_utils/by-name";
import { readToday } from "../people/_utils/read-today";
import { toIsoDay } from "../required/_utils/today";
import { GIVE_LOT } from "../work/give-lot";
import { giveMissing } from "../work/give-missing";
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
import { isPicked } from "./path-contract";

const MAX_GROUPS = 200;

/** Whoever comes in from now on, at the company or in some of its teams, or one person from a day. */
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

/** One for each team, so each can stop by itself. */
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

/** Whether whoever this names has it coming already, so nobody gets one month twice. */
function isGiven(givings: readonly { giving: Giving }[], to: PathTo): boolean {
  const live = givings.map(({ giving }) => giving).filter(({ whoeverJoins }) => whoeverJoins);

  if (to.kind === "everyone") {
    return live.length > 0;
  }

  return (
    to.kind === "groups" &&
    live.some(
      ({ forEveryone, groupIds }) => forEveryone || groupIds.some((id) => to.groupIds.includes(id)),
    )
  );
}

/** Whoever was put on the list before their first day has what makes their place ready to be done. */
async function prepareWhoIsComing(
  tx: TransactionClient,
  {
    now,
    organizationId,
    to,
    today,
  }: { now: Date; organizationId: string; to: PathTo; today: Date },
): Promise<void> {
  const people = await systemDb(tx, organizationId).teamsPerson.findMany({
    orderBy: [{ firstDay: "asc" }, { id: "asc" }],
    select: { id: true },
    take: GIVE_LOT,
    where: {
      approvedAt: { not: null },
      firstDay: { gt: today },
      leftOn: null,
      ...(to.kind === "groups" && { groups: { some: { groupId: { in: to.groupIds } } } }),
    },
  });

  await giveMissing(tx, { now, organizationId, personIds: people.map(({ id }) => id) });
}

async function readNames(db: SystemDb, to: PathTo): Promise<string[]> {
  if (to.kind === "everyone") {
    return [];
  }

  const found =
    to.kind === "groups"
      ? await db.teamsGroup.findMany({ select: { name: true }, where: { id: { in: to.groupIds } } })
      : await db.teamsPerson.findMany({ select: { name: true }, where: { id: to.personId } });

  return found.toSorted(byName).map(({ name }) => name);
}

/** Gives a first month to whoever comes in from now on, or to one person from a day. */
export const givePath = defineTeamsChange({
  input: z.strictObject({ pathId: uuidSchema(), to: pathToSchema }),
  name: "givePath",
  needs: "leads",
  output: z.object({ pathId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db: people, now, tx }, { pathId, to }) => {
    const { organizationId, personId: givenById } = actor;
    const path = await people.teamsPath.findFirst({ where: { id: pathId } });

    if (!path) {
      return notThere();
    }

    await checkTargets({ actor, db: people }, toTargets(to));
    await checkPlan({ db: people, organizationId, tx });

    const db = systemDb(tx, organizationId);
    const rows = readRows(path);
    const picked = rows.map(({ thing }) => thing).filter((thing) => isPicked(thing));

    if (picked.length === 0) {
      return refuse("nothingPicked");
    }

    await checkThings({ db: people, organizationId, tx }, picked);

    const { today } = await readToday(db, now);

    const [givings, { inIt }] = await Promise.all([
      readGivings(db, path),
      findWhoIsInIt(db, { pathId, today }),
    ]);

    if (isGiven(givings, to) || (to.kind === "person" && inIt.includes(to.personId))) {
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

/**
 * Nobody new gets it, and whoever is in it goes on to its end. Taken back from one person, what they haven't
 * started leaves them.
 */
export const stopPath = defineTeamsChange({
  input: z.strictObject({ from: stopSchema, pathId: uuidSchema() }),
  name: "stopPath",
  needs: "leads",
  output: z.object({ pathId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db: people, now, tx }, { from, pathId }) => {
    const { organizationId } = actor;
    const path = await people.teamsPath.findFirst({ where: { id: pathId } });

    if (!path) {
      return notThere();
    }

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

    await db.teamsAssignment.updateMany({
      data: from.kind === "person" ? { stoppedAt: now } : { whoeverJoins: false },
      where: { id: { in: ids } },
    });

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
