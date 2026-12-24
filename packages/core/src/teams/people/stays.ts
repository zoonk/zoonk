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

type Entering = {
  approvedAt: Date | null;
  email: string | null;
  firstDay: Date | null;
  id: string;
  leftOn: Date | null;
  number: string | null;
  stays: { id: string; toDay: Date | null }[];
  userId: string | null;
};

function isSame(a: string | null, b: string | null): boolean {
  return a !== null && a === b;
}

function isThere({ stays: [last] }: Pick<Entering, "stays">): boolean {
  return last !== undefined && last.toDay === null;
}

/** Whoever left and comes back may find that somebody there now has their account, email or number. */
async function findTaken(db: SystemDb, people: readonly Entering[]): Promise<Set<string>> {
  const back = people.filter(({ leftOn }) => leftOn !== null);

  if (back.length === 0) {
    return new Set();
  }

  const listed = (key: "email" | "number" | "userId") => ({
    [key]: { in: back.flatMap((person) => (person[key] ? [person[key]] : [])) },
  });

  const others = await db.teamsPerson.findMany({
    select: { email: true, number: true, userId: true },
    where: { OR: [listed("email"), listed("number"), listed("userId")], leftOn: null },
  });

  return new Set(
    back
      .filter(({ email, number, userId }) =>
        others.some(
          (other) =>
            isSame(email, other.email) ||
            isSame(number, other.number) ||
            isSame(userId, other.userId),
        ),
      )
      .map(({ id }) => id),
  );
}

/** Without a plan only the first person gets in, and everybody after them waits for it. */
async function countRoom(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<number> {
  if (await hasLivePlan(organizationId, { db: tx, now })) {
    return Number.POSITIVE_INFINITY;
  }

  const there = await systemDb(tx, organizationId).teamsStay.count({ where: { toDay: null } });
  return there === 0 ? 1 : 0;
}

async function startStays(
  db: SystemDb,
  { people, today }: { people: readonly Entering[]; today: Date },
): Promise<void> {
  // Taken out and brought back the same day is one day, on the bill too.
  const sameDay = people.flatMap(({ stays: [last] }) =>
    last?.toDay && last.toDay >= today ? [last.id] : [],
  );

  const again = new Set(sameDay);
  const fresh = people.filter(({ stays: [last] }) => !last || !again.has(last.id));

  await db.teamsStay.updateMany({ data: { toDay: null }, where: { id: { in: sameDay } } });

  await db.teamsStay.createMany({
    data: fresh.map(({ id: personId }) => ({ fromDay: today, personId })),
  });

  await db.teamsPerson.updateMany({
    data: { leavesOn: null, leftOn: null },
    where: { id: { in: people.map(({ id }) => id) } },
  });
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

  const [{ today }, { closedAt }, found] = await Promise.all([
    readToday(db, now),
    db.teamsCompany.findFirstOrThrow({ select: { closedAt: true } }),
    db.teamsPerson.findMany({
      include: { stays: { orderBy: { fromDay: "desc" }, take: 1 } },
      where: { id: { in: [...personIds] } },
    }),
  ]);

  const byId = new Map(found.map((person) => [person.id, person]));
  const people = personIds.flatMap((id) => byId.get(id) ?? []);

  const mayCome = people.filter(
    (person) =>
      !isThere(person) && person.approvedAt && !(person.firstDay && person.firstDay > today),
  );

  const taken = await findTaken(db, mayCome);
  const free = closedAt ? [] : mayCome.filter(({ id }) => !taken.has(id));
  const room = free.length > 0 ? await countRoom(tx, { now, organizationId }) : 0;
  const entering = free.slice(0, room);

  if (entering.length > 0) {
    await startStays(db, { people: entering, today });

    await giveMissing(tx, { now, organizationId, personIds: entering.map(({ id }) => id) });
  }

  const inside = new Set(
    [...entering, ...people.filter((person) => isThere(person))].map(({ id }) => id),
  );

  const ready = new Set(mayCome.map(({ id }) => id));

  const toAnswer = (id: string): OpenedStay => {
    if (!byId.has(id)) {
      return "notFound";
    }

    if (inside.has(id)) {
      return "opened";
    }

    if (!ready.has(id)) {
      return "notYet";
    }

    if (closedAt) {
      return "closed";
    }

    return taken.has(id) ? "taken" : "needsPlan";
  };

  return new Map(personIds.map((id) => [id, toAnswer(id)]));
}

export async function openStay(
  tx: TransactionClient,
  { personId, ...rest }: OnePerson,
): Promise<OpenedStay> {
  const answers = await openStays(tx, { ...rest, personIds: [personId] });
  return answers.get(personId) ?? "notFound";
}

/**
 * Whoever was taken out is on the list again: in at once, or waiting as they were, when their first day is still
 * ahead or there's no plan.
 */
export async function bringBack(
  tx: TransactionClient,
  { now, organizationId, personId }: OnePerson,
): Promise<OpenedStay> {
  const opened = await openStay(tx, { now, organizationId, personId });

  if (opened !== "needsPlan" && opened !== "notYet") {
    return opened;
  }

  const db = systemDb(tx, organizationId);

  const person = await db.teamsPerson.findFirst({
    include: { stays: { orderBy: { fromDay: "desc" }, take: 1 } },
    where: { approvedAt: { not: null }, id: personId, leftOn: { not: null } },
  });

  if (!person) {
    return "notFound";
  }

  const taken = await findTaken(db, [person]);

  if (taken.has(personId)) {
    return "taken";
  }

  await db.teamsPerson.updateMany({
    data: { leavesOn: null, leftOn: null },
    where: { id: personId },
  });

  await giveMissing(tx, { now, organizationId, personIds: [personId] });
  return opened;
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

/** Nobody leaves before their first day, as when somebody's taken out the day they came. */
async function closeStays(
  db: SystemDb,
  { leftOn, personIds, toDay }: { leftOn: Date; personIds: readonly string[]; toDay: Date },
): Promise<void> {
  const mine = { personId: { in: [...personIds] }, toDay: null };
  const later = await db.teamsStay.findMany({ where: { ...mine, fromDay: { gt: leftOn } } });
  const byDay = Map.groupBy(later, ({ fromDay }) => fromDay.getTime());

  await db.teamsPerson.updateMany({
    // An invitation opens nothing while they're out, and is theirs again if that was a mistake.
    data: { leavesOn: null, leftOn, role: "learns" },
    where: { id: { in: [...personIds] } },
  });

  await Promise.all(
    [...byDay.values()].map(async (stays) => {
      const day = stays[0]?.fromDay ?? leftOn;
      const ids = stays.map(({ personId }) => personId);

      await db.teamsStay.updateMany({
        data: { toDay: day > toDay ? day : toDay },
        where: { ...mine, personId: { in: ids } },
      });

      await db.teamsPerson.updateMany({ data: { leftOn: day }, where: { id: { in: ids } } });
    }),
  );

  await db.teamsStay.updateMany({ data: { toDay }, where: mine });
}

/**
 * The one function that ends stays, however people leave: by hand, by a list, by a list undone. Their next request
 * is refused. What they started and finished stays on the company's record, and what they never opened leaves it.
 * Nobody leaves when no owner would be left. It answers who left.
 *
 * The bill counts the days of a stay, so it ends today, or on the last day somebody set while it was still ahead.
 * A day that had passed when they said it is only for the record: with it, a month already used could be emptied.
 */
export async function endStays(
  tx: TransactionClient,
  {
    now,
    organizationId,
    personIds,
    saidLate,
    setAhead,
  }: ManyPeople & {
    /** Their last day, said once it had passed. */
    saidLate?: Date;
    /** Their last day, set before it came. */
    setAhead?: Date;
  },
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
  const toDay = setAhead && setAhead < today ? toUTCMidnight(setAhead) : today;
  const leftOn = saidLate && saidLate < toDay ? toUTCMidnight(saidLate) : toDay;
  const holders = await findWhoHolds(db, ids);

  // Closed first, so nothing is handed to somebody leaving in the same write.
  await closeStays(db, { leftOn, personIds: ids, toDay });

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
  { personId, ...rest }: OnePerson & { saidLate?: Date },
): Promise<EndedStay> {
  const ended = await endStays(tx, { ...rest, personIds: [personId] });

  if (ended === "lastOwner") {
    return ended;
  }

  return ended.length > 0 ? "ended" : "notFound";
}
