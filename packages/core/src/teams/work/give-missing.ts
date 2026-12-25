import "server-only";
import { type TeamsCompany, type TeamsWork, type TransactionClient } from "@zoonk/db";
import { latest } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type SystemDb, systemDb } from "../access/system-db";
import { hasLivePlan } from "../has-live-plan";
import { pickWorkingHours } from "../messages/working-hours";
import { IN_A_MONTH } from "../path/_utils/in-a-month";
import { type GivenRow, readGivenRows } from "../path/_utils/month-rows";
import { type HeldRow } from "../path/_utils/month-start";
import { isAwayOn } from "../people/_utils/is-away";
import { lockPeople } from "./_utils/lock-people";
import { type MovedWork, planWorks } from "./_utils/plan-works";
import { type PlannedAssignment, type PlannedPerson } from "./_utils/planned";
import { withoutWaiting } from "./_utils/without-waiting";

type Returned = { awayFrom: Date; on: Date };

function toHeldRow(given: GivenRow): HeldRow;
function toHeldRow(given: GivenRow | undefined): HeldRow | null;

function toHeldRow(given: GivenRow | undefined): HeldRow | null {
  return given
    ? {
        day: given.row.thing.day,
        kind: given.row.thing.kind,
        pathId: given.pathId,
        rowId: given.row.id,
      }
    : null;
}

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

  const rows = await readGivenRows(db, live);

  return live
    .filter(({ training }) => !training || training.state === "ready")
    .map(({ targets, ...assignment }) => {
      const given = rows.get(assignment.id);
      const givenOn = getDateInTimeZone({ date: assignment.createdAt, timeZone });

      return {
        ...assignment,
        datedOn: assignment.datedOn ?? givenOn,
        givenOn,
        groupIds: new Set(targets.flatMap(({ groupId }) => groupId ?? [])),
        month: given ? { ...toHeldRow(given), from: given.from } : null,
        personIds: new Set(targets.flatMap(({ personId }) => personId ?? [])),
      };
    });
}

/** Whoever works there, and whoever starts on a day ahead, for what makes their place ready. */
function listPeople(
  db: SystemDb,
  { isArriving, personIds, today }: { isArriving: boolean; personIds: string[]; today: Date },
) {
  return db.teamsPerson.findMany({
    include: {
      groups: {
        include: { group: { select: { workingHours: true } } },
        orderBy: [{ joinedOn: "asc" }, { groupId: "asc" }],
      },
      stays: { orderBy: { fromDay: "asc" } },
      works: { include: { assignment: { select: { language: true, pathId: true } } } },
    },
    where: {
      ...(!isArriving && {
        OR: [{ firstDay: { gt: today } }, { stays: { some: { toDay: null } } }],
      }),
      approvedAt: { not: null },
      id: { in: personIds },
      leftOn: null,
    },
  });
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

async function planPeople(
  db: SystemDb,
  {
    isArriving = false,
    now,
    personIds,
    redatedId = null,
    returned,
    timeZone,
    workingHours,
  }: {
    /** As if they came in this minute, to say what waits for somebody who isn't there yet. */
    isArriving?: boolean;
    now: Date;
    personIds: string[];
    redatedId?: string | null;
    returned?: Returned;
  } & Pick<TeamsCompany, "timeZone" | "workingHours">,
) {
  const today = getDateInTimeZone({ date: now, timeZone });
  const people = await listPeople(db, { isArriving, personIds, today });

  const assignments = await listAssignments(db, {
    groupIds: [...new Set(people.flatMap(({ groups }) => groups.map(({ groupId }) => groupId)))],
    personIds: people.map(({ id }) => id),
    timeZone,
  });

  const rows = await readGivenRows(
    db,
    people.flatMap(({ works }) => works.map(({ assignment }) => assignment)),
  );

  const nowOf = await db.findEarlier(people);

  const proofs = await db.teamsProof.findMany({
    where: {
      OR: [
        { personId: { in: people.map(({ id }) => id) } },
        // One from before they left counts until its date.
        {
          OR: [{ validUntil: null }, { validUntil: { gte: today } }],
          personId: { in: [...nowOf.keys()] },
        },
      ],
      correctedBy: { none: {} },
      trainingId: { not: null },
    },
  });

  const endOf = new Map(proofs.map(({ validUntil, workId }) => [workId, validUntil]));

  const plans = people.map((person) => {
    const stay = isArriving
      ? { createdAt: now, fromDay: latest(today, person.firstDay ?? today) }
      : person.stays.find(({ toDay }) => toDay === null);

    const planned: PlannedPerson = {
      back: returned ?? null,
      firstDay: person.firstDay,
      groups: person.groups.map(({ createdAt, groupId, joinedOn }) => ({
        addedAt: createdAt,
        groupId,
        joinedOn,
      })),
      id: person.id,
      proofs: proofs.flatMap((proof) => {
        const { doneOn, personId, source, trainingId, trainingVersion, validUntil, workId } = proof;
        const isEarlier = nowOf.get(personId) === person.id;
        const isTheirs = isEarlier || (personId === person.id && !workId);
        const isOurs = source === "here" || source === "inPerson";

        return trainingId && isTheirs
          ? [{ doneOn, isOurs, trainingId, validUntil, version: trainingVersion ?? undefined }]
          : [];
      }),
      since: latest(stay?.fromDay ?? today, person.firstDay ?? new Date(0)),
      stay: stay ? { fromDay: stay.fromDay, openedAt: stay.createdAt } : null,
      stays: person.stays,
      workingDays: pickWorkingHours([
        ...person.groups.map(({ group }) => group.workingHours),
        workingHours,
      ]).days,
      works: person.works.map(({ assignment, ...work }) => ({
        ...work,
        language: assignment.language,
        row: work.round === IN_A_MONTH.round ? toHeldRow(rows.get(work.assignmentId)) : null,
        validUntil: endOf.get(work.id) ?? null,
      })),
    };

    const plan = planWorks({ assignments, person: planned, redatedId, today });
    // Whoever is away gets nothing new before they're back. What they have still changes, or goes.
    return isAwayOn(today, person) ? { ...plan, create: [] } : plan;
  });

  return { people, plans };
}

/**
 * Giving, joining, moving, coming back, stopping and next year all end here, and asking twice changes
 * nothing.
 *
 * What came to be theirs is returned, for whoever writes to them. Up to `GIVE_LOT` people at once.
 */
export async function giveMissing(
  tx: TransactionClient,
  {
    now,
    organizationId,
    personIds,
    redatedId = null,
    returned,
  }: {
    now: Date;
    organizationId: string;
    personIds: readonly string[];
    redatedId?: string | null;
    returned?: Returned;
  },
): Promise<TeamsWork[]> {
  const ids = [...new Set(personIds)];

  if (ids.length === 0) {
    return [];
  }

  await lockPeople(tx, { organizationId, personIds: ids });

  const db = systemDb(tx, organizationId);

  const { closedAt, languages, timeZone, workingHours } = await db.teamsCompany.findFirstOrThrow({
    select: { closedAt: true, languages: true, timeZone: true, workingHours: true },
  });

  const { people, plans } = await planPeople(db, {
    now,
    personIds: ids,
    redatedId,
    returned,
    timeZone,
    workingHours,
  });

  await db.teamsWork.deleteMany({
    where: { doneOn: null, id: { in: plans.flatMap(({ drop }) => drop) }, startedOn: null },
  });

  await Promise.all(plans.flatMap(({ move }) => move.map((work) => moveWork(db, work))));

  const missing = await withoutWaiting(db, {
    missing: plans.flatMap(({ create }) => create),
    now,
    people: people.map(({ id, language }) => ({ id, language: language ?? languages[0] ?? null })),
  });

  return missing.length > 0 && (await mayGive(tx, { closedAt, now, organizationId }))
    ? db.teamsWork.createManyAndReturn({ data: missing, skipDuplicates: true })
    : [];
}

export async function findWhatWaits(
  tx: TransactionClient,
  { now, organizationId, personId }: { now: Date; organizationId: string; personId: string },
): Promise<Pick<TeamsWork, "dueOn" | "kind" | "situationId" | "trainingId">[]> {
  const db = systemDb(tx, organizationId);

  const { closedAt, timeZone, workingHours } = await db.teamsCompany.findFirstOrThrow({
    select: { closedAt: true, timeZone: true, workingHours: true },
  });

  if (!(await mayGive(tx, { closedAt, now, organizationId }))) {
    return [];
  }

  const { people, plans } = await planPeople(db, {
    isArriving: true,
    now,
    personIds: [personId],
    timeZone,
    workingHours,
  });

  // Somebody on the list before their first day may have something already.
  const open = people.flatMap(({ works }) => works.filter(({ doneOn }) => !doneOn));

  return [...open, ...plans.flatMap(({ create }) => create)].toSorted(
    (a, b) => Number(a.dueOn ?? Infinity) - Number(b.dueOn ?? Infinity),
  );
}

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
