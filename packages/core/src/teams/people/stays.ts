import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { toUTCMidnight } from "@zoonk/utils/date";
import { type SystemDb, systemDb } from "../access/system-db";
import { hasLivePlan } from "../has-live-plan";
import { giveMissing } from "../work/give-missing";
import { handOver } from "./_utils/hand-over";
import { lockCompany, lockStays } from "./_utils/lock-company";
import { readToday } from "./_utils/read-today";

type OnePerson = { now: Date; organizationId: string; personId: string };
type ManyPeople = { now: Date; organizationId: string; personIds: readonly string[] };

/**
 * `closed`: its owner closed the company, so nobody new comes in. `needsPlan`: they're the second and no plan is
 * live, so they wait and the page asks for one. `notYet`: nobody said yes to them, or their first day is ahead.
 * `taken`: somebody there now has their account, email or number.
 */
export type OpenedStay = "closed" | "needsPlan" | "notFound" | "notYet" | "opened" | "taken";

async function isTaken(
  db: SystemDb,
  person: { email: string | null; id: string; number: string | null; userId: string | null },
): Promise<boolean> {
  const { email, id, number, userId } = person;

  const same = [email && { email }, number && { number }, userId && { userId }].filter(
    (condition) => condition !== null && condition !== "",
  );

  const others =
    same.length > 0
      ? await db.teamsPerson.count({ where: { OR: same, id: { not: id }, leftOn: null } })
      : 0;

  return others > 0;
}

type Door = {
  isClosed: boolean;
  /** Nobody is there yet, so they come in with no plan. */
  isFirst: boolean;
  isPaid: boolean;
  today: Date;
};

/** Under the company's lock. */
async function letIn(
  tx: TransactionClient,
  {
    door: { isClosed, isFirst, isPaid, today },
    organizationId,
    personId,
  }: Omit<OnePerson, "now"> & { door: Door },
): Promise<OpenedStay> {
  const db = systemDb(tx, organizationId);

  const person = await db.teamsPerson.findFirst({
    include: { stays: { orderBy: { fromDay: "desc" }, take: 1 } },
    where: { id: personId },
  });

  if (!person) {
    return "notFound";
  }

  const [last] = person.stays;

  if (last && !last.toDay) {
    return "opened";
  }

  if (!person.approvedAt || (person.firstDay && person.firstDay > today)) {
    return "notYet";
  }

  if (isClosed) {
    return "closed";
  }

  if (person.leftOn && (await isTaken(db, person))) {
    return "taken";
  }

  if (!isFirst && !isPaid) {
    return "needsPlan";
  }

  // Taken out and brought back the same day is one day, on the bill too.
  await (last && last.toDay && last.toDay >= today
    ? db.teamsStay.updateMany({ data: { toDay: null }, where: { id: last.id } })
    : db.teamsStay.create({ data: { fromDay: today, personId } }));

  await db.teamsPerson.updateMany({
    data: { leavesOn: null, leftOn: null },
    where: { id: personId },
  });

  return "opened";
}

/**
 * The one function that lets people in: whoever joined, whoever was said yes to and whoever is back after leaving.
 * Under the company's lock, so two people joining at once can't both be its first. It gives them what reaches them.
 */
export async function openStays(
  tx: TransactionClient,
  { now, organizationId, personIds }: ManyPeople,
): Promise<Map<string, OpenedStay>> {
  await lockCompany(tx, organizationId);
  const db = systemDb(tx, organizationId);

  const [{ today }, { closedAt }, there, isPaid] = await Promise.all([
    readToday(db, now),
    db.teamsCompany.findFirstOrThrow({ select: { closedAt: true } }),
    db.teamsStay.count({ where: { toDay: null } }),
    hasLivePlan(organizationId, { db: tx, now }),
  ]);

  const answers = await personIds.reduce<Promise<[string, OpenedStay][]>>(
    async (earlier, personId) => {
      const before = await earlier;
      const isFirst = there === 0 && before.every(([, answer]) => answer !== "opened");
      const door = { isClosed: closedAt !== null, isFirst, isPaid, today };
      return [...before, [personId, await letIn(tx, { door, organizationId, personId })]];
    },
    Promise.resolve([]),
  );

  const opened = answers.flatMap(([id, answer]) => (answer === "opened" ? [id] : []));

  if (opened.length > 0) {
    await giveMissing(tx, { now, organizationId, personIds: opened });
  }

  return new Map(answers);
}

export async function openStay(
  tx: TransactionClient,
  { personId, ...rest }: OnePerson,
): Promise<OpenedStay> {
  const answers = await openStays(tx, { ...rest, personIds: [personId] });
  return answers.get(personId) ?? "notFound";
}

/** How many people wait at most to be let in by one write. */
const OPEN_LOT = 100;

/**
 * Whoever was waiting for the plan that just started, or for a first day that came. A hundred at a time: call it
 * again, each in a write of its own, until it lets nobody in.
 */
export async function openWaitingStays(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<number> {
  await lockCompany(tx, organizationId);

  const db = systemDb(tx, organizationId);
  const { today } = await readToday(db, now);

  const waiting = await db.teamsPerson.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true },
    take: OPEN_LOT,
    where: {
      OR: [{ firstDay: null }, { firstDay: { lte: today } }],
      approvedAt: { not: null },
      leftOn: null,
      stays: { none: { toDay: null } },
    },
  });

  const answers = await openStays(tx, {
    now,
    organizationId,
    personIds: waiting.map(({ id }) => id),
  });

  return [...answers.values()].filter((answer) => answer === "opened").length;
}

export type EndedStay = "ended" | "lastOwner" | "notFound";

/** Only somebody with something to hand over needs it handed over, and few people of a long list have. */
async function findWhoHolds(db: SystemDb, personIds: readonly string[]): Promise<string[]> {
  const ids = { in: [...personIds] };

  const holders = await db.teamsPerson.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true },
    where: {
      OR: [
        { answersFor: { some: {} } },
        { alsoAnswersFor: { some: {} } },
        { buddyOf: { some: {} } },
        { checks: { some: {} } },
        { groups: { some: { leads: true } } },
        { keeps: { some: {} } },
        { linksMade: { some: { stoppedAt: null } } },
        { notesToAnswer: { some: { answeredAt: null } } },
      ],
      id: ids,
    },
  });

  return holders.map(({ id }) => id);
}

/** Their last day can't come before their first, as when somebody's taken out the day they came. */
async function closeStays(
  db: SystemDb,
  { lastDay, personIds }: { lastDay: Date; personIds: readonly string[] },
): Promise<void> {
  const mine = { personId: { in: [...personIds] }, toDay: null };
  const later = await db.teamsStay.findMany({ where: { ...mine, fromDay: { gt: lastDay } } });
  const byDay = Map.groupBy(later, ({ fromDay }) => fromDay.getTime());

  await db.teamsPerson.updateMany({
    data: {
      inviteDigest: null,
      inviteEndsAt: null,
      leavesOn: null,
      leftOn: lastDay,
      role: "learns",
    },
    where: { id: { in: [...personIds] } },
  });

  await Promise.all(
    [...byDay.values()].map(async (stays) => {
      const day = stays[0]?.fromDay ?? lastDay;
      const ids = stays.map(({ personId }) => personId);

      await db.teamsStay.updateMany({
        data: { toDay: day },
        where: { ...mine, personId: { in: ids } },
      });

      await db.teamsPerson.updateMany({ data: { leftOn: day }, where: { id: { in: ids } } });
    }),
  );

  await db.teamsStay.updateMany({ data: { toDay: lastDay }, where: mine });
}

/**
 * The one function that ends stays, however people leave: by hand, by a list, by a list undone. Their next request
 * is refused. What they started and finished stays on the company's record, and what they never opened leaves it.
 * `day` is their last, today unless somebody said another that passed. Nobody leaves when no owner would be left.
 * It answers who left.
 */
export async function endStays(
  tx: TransactionClient,
  { day, now, organizationId, personIds }: ManyPeople & { day?: Date },
): Promise<"lastOwner" | string[]> {
  await lockCompany(tx, organizationId);

  const db = systemDb(tx, organizationId);

  const people = await db.teamsPerson.findMany({
    select: { id: true, role: true, userId: true },
    where: { id: { in: [...personIds] }, leftOn: null },
  });

  await lockStays(tx, { organizationId, userIds: people.flatMap(({ userId }) => userId ?? []) });

  const ids = people.map(({ id }) => id);

  const otherOwners = await db.teamsPerson.count({
    where: { id: { notIn: ids }, leftOn: null, role: "owns", stays: { some: { toDay: null } } },
  });

  if (people.some(({ role }) => role === "owns") && otherOwners === 0) {
    return "lastOwner";
  }

  const { today } = await readToday(db, now);
  const lastDay = day && day < today ? toUTCMidnight(day) : today;
  const holders = await findWhoHolds(db, ids);

  // Closed first, so nothing is handed to somebody leaving in the same write.
  await closeStays(db, { lastDay, personIds: ids });

  await holders.reduce<Promise<unknown>>(async (earlier, personId) => {
    await earlier;
    return handOver(db, { now, personId, tx });
  }, Promise.resolve());

  await db.teamsWork.deleteMany({
    where: { doneOn: null, personId: { in: ids }, startedOn: null },
  });

  return ids;
}

export async function endStay(
  tx: TransactionClient,
  { personId, ...rest }: OnePerson & { day?: Date },
): Promise<EndedStay> {
  const ended = await endStays(tx, { ...rest, personIds: [personId] });

  if (ended === "lastOwner") {
    return ended;
  }

  return ended.length > 0 ? "ended" : "notFound";
}
