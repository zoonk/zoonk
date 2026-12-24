import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { toUTCMidnight } from "@zoonk/utils/date";
import { type SystemDb, systemDb } from "../access/system-db";
import { hasLivePlan } from "../has-live-plan";
import { giveMissing } from "../work/give-missing";
import { handOver } from "./_utils/hand-over";
import { lockCompany } from "./_utils/lock-company";

type OnePerson = { now: Date; organizationId: string; personId: string };

/**
 * `closed`: its owner closed the company, so nobody new comes in. `needsPlan`: they're the second and no plan is live, so they wait and the page asks for one. `notYet`: nobody
 * said yes to them, or their first day is ahead. `taken`: somebody there now has their account, email or number.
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

async function needsPlan(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<boolean> {
  const others = await systemDb(tx, organizationId).teamsStay.count({ where: { toDay: null } });
  return others > 0 && !(await hasLivePlan(organizationId, { db: tx, now }));
}

/** Under the company's lock. */
async function letIn(
  tx: TransactionClient,
  { now, organizationId, personId }: OnePerson,
): Promise<OpenedStay> {
  const db = systemDb(tx, organizationId);
  const today = toUTCMidnight(now);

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

  if (await db.teamsCompany.count({ where: { closedAt: { not: null } } })) {
    return "closed";
  }

  if (person.leftOn && (await isTaken(db, person))) {
    return "taken";
  }

  if (await needsPlan(tx, { now, organizationId })) {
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
 * The one function that lets somebody in: whoever joined, whoever was said yes to and whoever is back after
 * leaving. Under the company's lock, so two people joining at once can't both be its first. It gives them what
 * reaches them.
 */
export async function openStay(tx: TransactionClient, person: OnePerson): Promise<OpenedStay> {
  const { now, organizationId, personId } = person;
  await lockCompany(tx, organizationId);
  const answer = await letIn(tx, person);

  if (answer === "opened") {
    await giveMissing(tx, { now, organizationId, personIds: [personId] });
  }

  return answer;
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

  const waiting = await systemDb(tx, organizationId).teamsPerson.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true },
    take: OPEN_LOT,
    where: {
      OR: [{ firstDay: null }, { firstDay: { lte: toUTCMidnight(now) } }],
      approvedAt: { not: null },
      leftOn: null,
      stays: { none: { toDay: null } },
    },
  });

  const opened = await waiting.reduce<Promise<string[]>>(async (earlier, { id: personId }) => {
    const before = await earlier;
    const answer = await letIn(tx, { now, organizationId, personId });
    return answer === "opened" ? [...before, personId] : before;
  }, Promise.resolve([]));

  await giveMissing(tx, { now, organizationId, personIds: opened });
  return opened.length;
}

export type EndedStay = "ended" | "lastOwner" | "notFound";

/**
 * The one function that ends a stay, however somebody leaves: by hand, by a list, by a list undone. The next
 * request of theirs is refused. What they started and finished stays on the company's record, and what they
 * never opened leaves it. `day` is their last, today unless somebody said another that passed.
 */
export async function endStay(
  tx: TransactionClient,
  { day, now, organizationId, personId }: OnePerson & { day?: Date },
): Promise<EndedStay> {
  await lockCompany(tx, organizationId);

  const db = systemDb(tx, organizationId);

  const person = await db.teamsPerson.findFirst({
    include: { stays: { where: { toDay: null } } },
    where: { id: personId, leftOn: null },
  });

  if (!person) {
    return "notFound";
  }

  const otherOwners = await db.teamsPerson.count({
    where: { id: { not: personId }, leftOn: null, role: "owns", stays: { some: { toDay: null } } },
  });

  if (person.role === "owns" && otherOwners === 0) {
    return "lastOwner";
  }

  const [stay] = person.stays;
  const today = toUTCMidnight(now);
  const asked = day && day < today ? toUTCMidnight(day) : today;
  const lastDay = stay && asked < stay.fromDay ? stay.fromDay : asked;

  await db.teamsStay.updateMany({ data: { toDay: lastDay }, where: { personId, toDay: null } });

  await handOver(db, { now, personId });

  await db.teamsPerson.updateMany({
    data: {
      inviteDigest: null,
      inviteEndsAt: null,
      leavesOn: null,
      leftOn: lastDay,
      role: "learns",
    },
    where: { id: personId },
  });

  await db.teamsWork.deleteMany({ where: { doneOn: null, personId, startedOn: null } });
  return "ended";
}
