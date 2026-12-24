import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { claimPlanDays } from "../../contracts/claim-plan-days";
import { readHeldPlans } from "../../contracts/find-plans";
import { toDay, toMoments } from "../../contracts/shorten-contract";
import { findSigner } from "../staff/give-school-plan";
import { countStudents } from "./count-students";

const TRIAL_DAYS = 60;

/** Every school opened from the same row of an official list, so a second one gets no second trial. */
async function listSame(tx: TransactionClient, schoolId: string): Promise<string[]> {
  const { officialSchoolId } = await tx.school.findUniqueOrThrow({
    select: { officialSchoolId: true },
    where: { id: schoolId },
  });

  if (!officialSchoolId) {
    return [schoolId];
  }

  await tx.$queryRaw`SELECT 1 FROM official_schools WHERE id = ${officialSchoolId}::uuid FOR UPDATE`;
  const same = await tx.school.findMany({ select: { id: true }, where: { officialSchoolId } });
  return same.map(({ id }) => id);
}

/**
 * Sixty days with everything, once in a school's life and with no card. It's a contract with no price, as one
 * our team gives, so the same page shows it and our team sees it coming to its end.
 */
export async function startTrial({
  contact,
  schoolId,
}: {
  contact: { email: string; name: string };
  schoolId: string;
}): Promise<"hadPlan" | "started"> {
  const [family, students] = await Promise.all([findSigner(schoolId), countStudents(schoolId)]);

  if (!family) {
    return "hadPlan";
  }

  return prisma.$transaction(async (tx) => {
    const { timeZone } = family;
    const startsOn = getIsoDay({ now: new Date(), timeZone });
    const endsOn = addIsoDays({ day: startsOn, days: TRIAL_DAYS });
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
      return "hadPlan";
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
        contactEmail: contact.email,
        contactName: contact.name || contact.email,
        endsOn: toDay(endsOn),
        givenAt: new Date(),
        organizationId: schoolId,
        people: students,
        product: "schools",
        startsOn: toDay(startsOn),
        state: "agreed",
        subscriptionId,
      },
    });

    return "started";
  });
}
