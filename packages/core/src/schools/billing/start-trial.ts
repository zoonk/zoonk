import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { addIsoDays, getIsoDay, parseIsoDay } from "@zoonk/utils/calendar-day";
import { claimPlanDays } from "../../contracts/claim-plan-days";
import { readHeldPlans } from "../../contracts/find-plans";
import { toMoments } from "../../contracts/shorten-contract";
import { countStudentsNow } from "../people/count-students";
import { findSigner } from "../staff/give-school-plan";

/** The day it starts is the first. */
const TRIAL_DAYS = 60;

/** Who starts it, from their session. */
type Person = { email: string; id: string; name: string };

/**
 * Whether this person's trial at another school our team hasn't confirmed is still going, so opening schools
 * that don't exist gives one trial and not many.
 */
async function hasUnconfirmedTrial({
  person,
  schoolId,
  tx,
}: {
  person: Person;
  schoolId: string;
  tx: TransactionClient;
}): Promise<boolean> {
  await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${person.id}::uuid FOR UPDATE`;

  const started = await tx.organizationContract.findMany({
    select: { organizationId: true },
    where: {
      contactEmail: person.email,
      givenById: null,
      organizationId: { not: schoolId },
      price: null,
      product: "schools",
      subscriptionId: { not: null },
    },
  });

  const ids = started.flatMap(({ organizationId }) => organizationId ?? []);
  return (await tx.school.count({ where: { confirmedAt: null, id: { in: ids } } })) > 0;
}

/**
 * This school, and any our team confirmed as the same one of an official list, so a second one gets no second
 * trial. One nobody confirmed may be someone else using the school's name, and takes nothing from it.
 */
async function listSame(tx: TransactionClient, schoolId: string): Promise<string[]> {
  const { officialSchoolId } = await tx.school.findUniqueOrThrow({
    select: { officialSchoolId: true },
    where: { id: schoolId },
  });

  if (!officialSchoolId) {
    return [schoolId];
  }

  await tx.$queryRaw`SELECT 1 FROM official_schools WHERE id = ${officialSchoolId}::uuid FOR UPDATE`;

  const same = await tx.school.findMany({
    select: { id: true },
    where: { OR: [{ id: schoolId }, { confirmedAt: { not: null }, officialSchoolId }] },
  });

  return same.map(({ id }) => id);
}

/**
 * Sixty days with everything, once in a school's life and with no card. It's a contract with no price, as one
 * our team gives, so the same page shows it and our team sees it coming to its end.
 */
export async function startTrial({
  person,
  schoolId,
}: {
  person: Person;
  schoolId: string;
}): Promise<{ problem?: "hasPlan" | "otherWaits" }> {
  const [family, students] = await Promise.all([findSigner(schoolId), countStudentsNow(schoolId)]);

  // A teacher alone has nothing to try, and a network's schools try for themselves.
  if (!family || family.kind !== "school") {
    return { problem: "hasPlan" };
  }

  return prisma.$transaction(async (tx) => {
    const { timeZone } = family;
    const startsOn = getIsoDay({ now: new Date(), timeZone });
    const endsOn = addIsoDays({ day: startsOn, days: TRIAL_DAYS - 1 });
    const { endsAt, startsAt } = toMoments({ endsOn, startsOn, timeZone });
    const same = await listSame(tx, schoolId);

    const onThoseDays = await claimPlanDays({
      asked: { coveredIds: [], endsAt, referenceId: schoolId, startsAt },
      family,
      product: "schools",
      tx,
    });

    const before = await readHeldPlans({ db: tx, organizationIds: same, product: "schools" });

    if (onThoseDays.length > 0 || before.length > 0) {
      return { problem: "hasPlan" };
    }

    if (await hasUnconfirmedTrial({ person, schoolId, tx })) {
      return { problem: "otherWaits" };
    }

    const { id: subscriptionId } = await tx.subscription.create({
      data: {
        periodEnd: endsAt,
        periodStart: startsAt,
        plan: "schoolAndLessons",
        provider: "zoonk",
        referenceId: schoolId,
        status: "trialing",
      },
      select: { id: true },
    });

    await tx.organizationContract.create({
      data: {
        contactEmail: person.email,
        contactName: person.name || person.email,
        endsOn: parseIsoDay(endsOn),
        givenAt: new Date(),
        organizationId: schoolId,
        people: students,
        product: "schools",
        startsOn: parseIsoDay(startsOn),
        state: "agreed",
        subscriptionId,
      },
    });

    return {};
  });
}
