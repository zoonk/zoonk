import "server-only";
import { type TeamsWork, type TransactionClient, asc, foundRow, tables } from "@zoonk/db";
import { latest } from "@zoonk/utils/calendar-day";
import { chunk } from "@zoonk/utils/chunk";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { inTurn } from "../../_utils/in-turn";
import { matching } from "../access/matching";
import { type SystemDb, systemDb } from "../access/system-db";
import { oweGiven } from "../messages/owe-message";
import { getWorkingMoment, pickWorkingHours } from "../messages/working-hours";
import { IN_A_MONTH, isOnMonthAlone } from "../path/_utils/in-a-month";
import { readGivenRows } from "../path/_utils/month-rows";
import { isAwayOn } from "../people/_utils/is-away";
import { lockPeople } from "./_utils/lock-people";
import { mayGive } from "./_utils/may-give";
import { type MovedWork, type NewWork } from "./_utils/plan-open";
import { planWorks } from "./_utils/plan-works";
import { type PlannedPerson } from "./_utils/planned";
import { type PlannedCompany, listAssignments, toHeldRow } from "./_utils/planned-assignments";
import { toPlannedProofs } from "./_utils/planned-proofs";
import { withoutWaiting } from "./_utils/without-waiting";
import { GIVE_LOT } from "./give-lot";

const PLANNED_COMPANY = {
  country: true,
  region: true,
  timeZone: true,
  workingHours: true,
} as const;

type Returned = { awayFrom: Date; on: Date };

/** Whoever works there, and whoever starts on a day ahead, for what makes their place ready. */
function listPeople(
  db: SystemDb,
  { isArriving, personIds, today }: { isArriving: boolean; personIds: string[]; today: Date },
) {
  return db.query.teamsPeople.findMany({
    where: {
      ...(!isArriving && {
        OR: [{ firstDay: { gt: today } }, { stays: { toDay: { isNull: true } } }],
      }),
      approvedAt: { isNotNull: true },
      id: { in: [...personIds] },
      leftOn: { isNull: true },
    },
    with: {
      groups: {
        orderBy: (row) => [asc(row.joinedOn), asc(row.groupId)],
        with: { group: { columns: { workingHours: true } } },
      },
      stays: { orderBy: { fromDay: "asc" } },
      works: { with: { assignment: { columns: { language: true, pathId: true } } } },
    },
  });
}

async function moveWork(db: SystemDb, { id, ...data }: MovedWork): Promise<void> {
  await db
    .update(tables.teamsWorks)
    .set(data)
    .where(matching.teamsWorks({ doneOn: { isNull: true }, id }));
}

async function planPeople(
  db: SystemDb,
  {
    company,
    isArriving = false,
    now,
    personIds,
    redatedId = null,
    rescheduledId = null,
    returned,
    tx,
  }: {
    company: PlannedCompany;
    /** As if they came in this minute, to say what waits for somebody who isn't there yet. */
    isArriving?: boolean;
    now: Date;
    personIds: string[];
    redatedId?: string | null;
    rescheduledId?: string | null;
    returned?: Returned;
    tx: TransactionClient;
  },
) {
  const { timeZone, workingHours } = company;
  const today = getDateInTimeZone({ date: now, timeZone });
  const people = await listPeople(db, { isArriving, personIds, today });

  const assignmentsFor = await listAssignments(db, {
    company,
    groupIds: [...new Set(people.flatMap(({ groups }) => groups.map(({ groupId }) => groupId)))],
    personIds: people.map(({ id }) => id),
    tx,
  });

  const rows = await readGivenRows(
    db,
    people.flatMap(({ works }) => works.map(({ assignment }) => assignment)),
  );

  const nowOf = await db.findEarlier(people);

  const proofs = await db.query.teamsProofs.findMany({
    where: {
      correctedBy: false,
      personId: { in: [...people.map(({ id }) => id), ...nowOf.keys()] },
      trainingId: { isNotNull: true },
    },
  });

  const endOf = new Map(proofs.map(({ validUntil, workId }) => [workId, validUntil]));

  const plans = people.map((person) => {
    const stay = isArriving
      ? { createdAt: now, fromDay: latest(today, person.firstDay ?? today) }
      : person.stays.find(({ toDay }) => toDay === null);

    const hours = pickWorkingHours([
      ...person.groups.map(({ group }) => group.workingHours),
      workingHours,
    ]);

    const planned: PlannedPerson = {
      back: returned ?? null,
      firstDay: person.firstDay,
      groups: person.groups.map(({ createdAt, groupId, joinedOn }) => ({
        addedAt: createdAt,
        groupId,
        joinedOn,
      })),
      id: person.id,
      proofs: toPlannedProofs(proofs, { nowOf, personId: person.id }),
      records: proofs.filter(({ personId }) => (nowOf.get(personId) ?? personId) === person.id),
      since: latest(stay?.fromDay ?? today, person.firstDay ?? new Date(0)),
      stay: stay ? { fromDay: stay.fromDay, openedAt: stay.createdAt } : null,
      stays: person.stays,
      toldOn: getDateInTimeZone({
        date: getWorkingMoment({ after: now, hours, timeZone }),
        timeZone,
      }),
      workingDays: hours.days,
      works: person.works.map(({ assignment, ...work }) => ({
        ...work,
        language: assignment.language,
        row: work.round === IN_A_MONTH.round ? toHeldRow(rows.get(work.assignmentId)) : null,
        validUntil: endOf.get(work.id) ?? null,
      })),
    };

    const plan = planWorks({
      assignments: assignmentsFor(person.lawGroups),
      person: planned,
      redatedId,
      rescheduledId,
      today,
    });
    // Whoever is away gets nothing new before they're back. What they have still changes, or goes.
    return isAwayOn(today, person) ? { ...plan, create: [] } : plan;
  });

  return { assignmentsFor, people, plans };
}

type Planned = Awaited<ReturnType<typeof planPeople>>;

/**
 * Nobody writes to somebody about what they find there as they come in, which their invitation says too, or about one
 * more thing on the page of a month they're in.
 */
function listFound(
  { assignmentsFor, people }: Planned,
  { isComingIn, missing }: { isComingIn: boolean; missing: readonly NewWork[] },
): ReadonlySet<NewWork> {
  const pathOf = new Map(
    assignmentsFor([]).flatMap(({ id, month }) => (month ? [[id, month.pathId]] : [])),
  );

  const isIn = new Set(
    isComingIn
      ? []
      : people.filter(({ stays }) => stays.some(({ toDay }) => !toDay)).map(({ id }) => id),
  );

  const months = new Set(
    people.flatMap(({ id, works }) =>
      works.flatMap(({ assignment: { pathId } }) => (pathId ? [`${id}:${pathId}`] : [])),
    ),
  );

  return new Set(
    missing.filter((work) => {
      const pathId = pathOf.get(work.assignmentId) ?? null;
      const isOnPage = isOnMonthAlone({ ...work, assignment: { pathId } });
      return !isIn.has(work.personId) || (isOnPage && months.has(`${work.personId}:${pathId}`));
    }),
  );
}

/** What they have that no message told them of, such as when the mail service refused it for days. */
function listUntold({ people, plans }: Planned) {
  const dropped = new Set(plans.flatMap(({ drop }) => drop));

  return people
    .filter(({ stays }) => stays.some(({ toDay }) => !toDay))
    .flatMap(({ works }) => works)
    .filter(({ doneOn, id, toldAt }) => !doneOn && !toldAt && !dropped.has(id));
}

/**
 * Giving, joining, moving, coming back, stopping and next year all end here, and asking twice changes
 * nothing. Whoever got something hears of it once, whoever gave it and whatever the write was for.
 *
 * Up to `GIVE_LOT` people at once.
 */
export async function giveMissing(
  tx: TransactionClient,
  {
    isComingIn = false,
    now,
    organizationId,
    personIds,
    redatedId = null,
    rescheduledId = null,
    returned,
  }: {
    /** This write lets them in. */
    isComingIn?: boolean;
    now: Date;
    organizationId: string;
    personIds: readonly string[];
    redatedId?: string | null;
    /** What its law's dates changed for: another round nobody began follows them. */
    rescheduledId?: string | null;
    returned?: Returned;
  },
): Promise<void> {
  const ids = [...new Set(personIds)];

  if (ids.length === 0) {
    return;
  }

  await lockPeople(tx, { organizationId, personIds: ids });

  const db = systemDb(tx, organizationId);

  const { closedAt, languages, ...company } = foundRow(
    await db.query.teamsCompanies.findFirst({
      columns: { ...PLANNED_COMPANY, closedAt: true, languages: true },
    }),
  );

  const planned = await planPeople(db, {
    company,
    now,
    personIds: ids,
    redatedId,
    rescheduledId,
    returned,
    tx,
  });

  const { people, plans } = planned;

  await db
    .delete(tables.teamsWorks)
    .where(
      matching.teamsWorks({
        doneOn: { isNull: true },
        id: { in: plans.flatMap(({ drop }) => drop) },
        startedOn: { isNull: true },
      }),
    );

  await inTurn(
    plans.flatMap(({ move }) => move),
    (work) => moveWork(db, work),
  );

  const missing = await withoutWaiting(db, {
    missing: plans.flatMap(({ create }) => create),
    now,
    organizationId,
    people: people.map(({ id, language }) => ({ id, language: language ?? languages[0] ?? null })),
    tx,
  });

  const untold = listUntold(planned);
  const isNothing = missing.length + untold.length === 0;

  if (isNothing || !(await mayGive(tx, { closedAt, now, organizationId }))) {
    return;
  }

  const found = listFound(planned, { isComingIn, missing });

  const works =
    missing.length === 0
      ? []
      : await db
          .insert(tables.teamsWorks)
          .values(missing.map((work) => ({ ...work, toldAt: found.has(work) ? now : null })))
          .onConflictDoNothing()
          .returning();

  await oweGiven(tx, {
    now,
    organizationId,
    // The last of each person's names their message, and one being sent has an older one's name.
    works: [...untold, ...works.filter(({ toldAt }) => toldAt === null)],
  });
}

/** However many people, in one write. */
export async function giveMissingToAll(
  tx: TransactionClient,
  { personIds, ...given }: { now: Date; organizationId: string; personIds: readonly string[] },
): Promise<void> {
  await inTurn(chunk([...new Set(personIds)], GIVE_LOT), (lot) =>
    giveMissing(tx, { ...given, personIds: lot }),
  );
}

/** What these people get the moment they're in, as if that were now: what waits for whoever isn't there yet. */
export async function findWhatWaits(
  tx: TransactionClient,
  {
    now,
    organizationId,
    personIds,
  }: { now: Date; organizationId: string; personIds: readonly string[] },
): Promise<
  Pick<TeamsWork, "assignmentId" | "dueOn" | "kind" | "personId" | "situationId" | "trainingId">[]
> {
  const db = systemDb(tx, organizationId);

  const { closedAt, ...company } = foundRow(
    await db.query.teamsCompanies.findFirst({ columns: { ...PLANNED_COMPANY, closedAt: true } }),
  );

  if (!(await mayGive(tx, { closedAt, now, organizationId }))) {
    return [];
  }

  const { people, plans } = await planPeople(db, {
    company,
    isArriving: true,
    now,
    personIds: [...personIds],
    tx,
  });

  // Somebody on the list before their first day may have something already.
  const open = people.flatMap(({ works }) => works.filter(({ doneOn }) => !doneOn));

  return [...open, ...plans.flatMap(({ create }) => create)].toSorted(
    (a, b) => Number(a.dueOn ?? Infinity) - Number(b.dueOn ?? Infinity),
  );
}
