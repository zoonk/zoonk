import "server-only";
import { type TeamsWork, type TransactionClient } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type SystemDb, systemDb } from "../access/system-db";
import { hasLivePlan } from "../has-live-plan";
import { lockPeople } from "./_utils/lock-people";
import {
  type MovedWork,
  type PlannedAssignment,
  type PlannedPerson,
  planWorks,
} from "./_utils/plan-works";

/** How many people one write gives to. A bigger group goes in lots, from a workflow. */
export const GIVE_LOT = 500;

type Returned = {
  /** Since when they were away, when this is about their coming back. */
  awayFrom: Date;
};

async function listAssignments(
  db: SystemDb,
  { groupIds, personIds, timeZone }: { groupIds: string[]; personIds: string[]; timeZone: string },
): Promise<PlannedAssignment[]> {
  const live = await db.teamsAssignment.findMany({
    include: { targets: true, training: { select: { state: true } } },
    where: {
      OR: [
        { forEveryone: true },
        {
          targets: {
            some: { OR: [{ groupId: { in: groupIds } }, { personId: { in: personIds } }] },
          },
        },
      ],
      stoppedAt: null,
    },
  });

  return live
    .filter(({ training }) => !training || training.state === "ready")
    .map(({ targets, ...assignment }) => ({
      ...assignment,
      givenOn: getDateInTimeZone({ date: assignment.createdAt, timeZone }),
      groupIds: new Set(targets.flatMap(({ groupId }) => groupId ?? [])),
      personIds: new Set(targets.flatMap(({ personId }) => personId ?? [])),
    }));
}

/** Only whoever works there and isn't away. Whoever is away gets it the day they're back. */
async function listPeople(
  db: SystemDb,
  { personIds, today }: { personIds: string[]; today: Date },
) {
  const people = await db.teamsPerson.findMany({
    include: {
      groups: { select: { groupId: true, joinedOn: true } },
      stays: { orderBy: { fromDay: "asc" } },
      works: { include: { assignment: { select: { language: true } } } },
    },
    where: {
      approvedAt: { not: null },
      id: { in: personIds },
      leftOn: null,
      stays: { some: { toDay: null } },
    },
  });

  return people.filter(
    ({ awayFrom, awayUntil }) =>
      !awayFrom || awayFrom > today || (awayUntil !== null && awayUntil <= today),
  );
}

/** Nothing new comes from a company that's closed or doesn't pay, but for somebody who's there alone. */
async function mayGive(
  tx: TransactionClient,
  { closedAt, now, organizationId }: { closedAt: Date | null; now: Date; organizationId: string },
): Promise<boolean> {
  if (closedAt) {
    return false;
  }

  if (await hasLivePlan(organizationId, { db: tx, now })) {
    return true;
  }

  const there = await systemDb(tx, organizationId).teamsStay.count({ where: { toDay: null } });
  return there <= 1;
}

async function moveWork(db: SystemDb, { id, ...data }: MovedWork): Promise<void> {
  await db.teamsWork.updateMany({ data, where: { doneOn: null, id } });
}

/**
 * Brings the lists of these people up to today: what reaches them, less what they have. Giving, joining,
 * moving, coming back, stopping and next year all end here, and asking twice changes nothing.
 *
 * What came to be theirs is returned, for whoever writes to them. Up to `GIVE_LOT` people at once.
 */
export async function giveMissing(
  tx: TransactionClient,
  {
    now,
    organizationId,
    personIds,
    returned,
  }: { now: Date; organizationId: string; personIds: readonly string[]; returned?: Returned },
): Promise<TeamsWork[]> {
  const ids = [...new Set(personIds)];

  if (ids.length === 0) {
    return [];
  }

  await lockPeople(tx, { organizationId, personIds: ids });

  const db = systemDb(tx, organizationId);

  const { closedAt, timeZone } = await db.teamsCompany.findFirstOrThrow({
    select: { closedAt: true, timeZone: true },
  });

  const today = getDateInTimeZone({ date: now, timeZone });
  const people = await listPeople(db, { personIds: ids, today });

  const assignments = await listAssignments(db, {
    groupIds: [...new Set(people.flatMap(({ groups }) => groups.map(({ groupId }) => groupId)))],
    personIds: people.map(({ id }) => id),
    timeZone,
  });

  const proofs = await db.teamsProof.findMany({
    where: {
      correctedBy: { none: {} },
      personId: { in: people.map(({ id }) => id) },
      trainingId: { not: null },
      workId: null,
    },
  });

  const plans = people.map((person) => {
    const planned: PlannedPerson = {
      back: returned ? { awayFrom: returned.awayFrom, on: today } : null,
      groups: person.groups,
      id: person.id,
      proofs: proofs.flatMap(({ doneOn, personId, trainingId, validUntil }) =>
        personId === person.id && trainingId ? [{ doneOn, trainingId, validUntil }] : [],
      ),
      since: person.firstDay ?? person.stays[0]?.fromDay ?? today,
      works: person.works.map(({ assignment, ...work }) => ({
        ...work,
        language: assignment.language,
      })),
    };

    return planWorks({ assignments, person: planned, today });
  });

  await db.teamsWork.deleteMany({
    where: { doneOn: null, id: { in: plans.flatMap(({ drop }) => drop) }, startedOn: null },
  });

  await Promise.all(plans.flatMap(({ move }) => move.map((work) => moveWork(db, work))));

  const missing = plans.flatMap(({ create }) => create);

  return missing.length > 0 && (await mayGive(tx, { closedAt, now, organizationId }))
    ? db.teamsWork.createManyAndReturn({ data: missing, skipDuplicates: true })
    : [];
}

/** Everybody something given reaches today, to give it to them or to tidy their lists when it stops. */
export async function findReachedPeople(db: SystemDb, assignmentId: string): Promise<string[]> {
  const assignment = await db.teamsAssignment.findFirst({
    include: { targets: true },
    where: { id: assignmentId },
  });

  if (!assignment) {
    return [];
  }

  const groupIds = assignment.targets.flatMap(({ groupId }) => groupId ?? []);
  const targets = assignment.targets.flatMap(({ personId }) => personId ?? []);

  const people = await db.teamsPerson.findMany({
    orderBy: { id: "asc" },
    select: { id: true },
    where: {
      leftOn: null,
      stays: { some: { toDay: null } },
      ...(!assignment.forEveryone && {
        OR: [
          { id: { in: targets } },
          { groups: { some: { groupId: { in: groupIds } } } },
          { works: { some: { assignmentId, doneOn: null } } },
        ],
      }),
    },
  });

  return people.map(({ id }) => id);
}
