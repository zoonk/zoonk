import "server-only";
import { type Filter, type TransactionClient, db, jsonAt } from "@zoonk/db";
import { readAiPrice } from "../../brands/billing/_utils/ai-price";
import { readBillTerms } from "../../brands/billing/_utils/bill-terms";
import { listHeld } from "../../brands/billing/_utils/held";
import { getRoom } from "../../brands/billing/_utils/period";
import { findBrandSubscription } from "../../brands/sites/subscription";

/**
 * What a claim is for. Both ids are the client's word until this file checks them. A null goal says
 * the lesson is for none; without one, any of the person's goals that holds the lesson counts.
 */
export type ClaimSubject = {
  goalId?: string | null;
  /** The language it teaches, for a goal that has no row yet. Null when it teaches none. */
  language?: string | null;
  lessonId?: string | null;
};

export type Sponsor = {
  /** A finish of the lesson goes on the bill; the private first stop's never does. */
  billsFinish: boolean;
  goalId: string | null;
  organizationId: string;
  /** Part of a lesson the company already admitted, which a full bill never interrupts. */
  started: boolean;
};

type SponsorQuery = {
  db?: TransactionClient;
  now: Date;
  /** The site the request reached, whose every page belongs to that company. */
  organizationId?: string | null;
  subject?: ClaimSubject;
  userId: string;
};

/** The lesson is the company's own, or the one written for this person that opens the plan. */
function heldLesson({ lessonId, userId }: { lessonId: string; userId: string }) {
  return {
    OR: [
      { lesson: { organizationId: { isNotNull: true }, ownerId: { isNull: true } } },
      { RAW: (row) => jsonAt(row.facts, ["firstStop"]).eq(true), lesson: { ownerId: userId } },
    ],
    lessonId,
  } satisfies Filter<"planItems">;
}

/**
 * The person's goal with a company whose plan holds the lesson. A goal they opened it from must be
 * that one, so a company never pays for a lesson studied for something else.
 */
async function findLessonGoal(
  client: TransactionClient,
  { goalId, lessonId, userId }: { goalId?: string | null; lessonId: string; userId: string },
) {
  const items = await client.query.planItems.findMany({
    columns: {},
    where: {
      ...heldLesson({ lessonId, userId }),
      plan: {
        goal: { ...(goalId && { id: goalId }), organizationId: { isNotNull: true }, userId },
      },
    },
    with: {
      lesson: { columns: { organizationId: true, ownerId: true } },
      plan: { columns: {}, with: { goal: true } },
    },
  });

  const held = items.find(
    ({ lesson, plan }) =>
      lesson?.ownerId === userId || lesson?.organizationId === plan.goal.organizationId,
  );

  return held ? { billsFinish: !held.lesson?.ownerId, goal: held.plan.goal } : null;
}

async function findStartedSponsor(
  client: TransactionClient,
  { subject, userId }: Pick<SponsorQuery, "subject" | "userId">,
): Promise<Sponsor | null> {
  const lessonId = subject?.lessonId;

  const start = lessonId
    ? await client.query.usageRecords.findFirst({
        columns: { countedAt: true, sponsorOrganizationId: true },
        where: { kind: "lessonStart", targetId: lessonId, userId },
      })
    : null;

  return start?.countedAt && start.sponsorOrganizationId
    ? {
        billsFinish: false,
        goalId: subject?.goalId ?? null,
        organizationId: start.sponsorOrganizationId,
        started: true,
      }
    : null;
}

async function findGoalSponsor(
  client: TransactionClient,
  { organizationId, subject, userId }: SponsorQuery,
): Promise<{ openingId: string | null; sponsor: Sponsor } | null> {
  const goal = subject?.goalId
    ? await client.query.goals.findFirst({ where: { id: subject.goalId, userId } })
    : null;

  const payer = goal ? goal.organizationId : (organizationId ?? null);

  return payer
    ? {
        openingId: goal?.brandOpeningId ?? null,
        sponsor: {
          billsFinish: false,
          goalId: goal?.id ?? null,
          organizationId: payer,
          started: false,
        },
      }
    : null;
}

/** The company pays people it knows: an account that accepted its notice, on a page that's up. */
export async function canPay(
  client: TransactionClient,
  {
    now,
    openingId,
    organizationId,
    userId,
  }: { now: Date; openingId: string | null; organizationId: string; userId: string },
): Promise<boolean> {
  if (readAiPrice() === null) {
    return false;
  }

  const person = await client.query.brandPeople.findFirst({
    columns: {},
    where: {
      consentedAt: { isNotNull: true },
      organizationId,
      user: { isAnonymous: false },
      userId,
    },
    with: { organization: { columns: {}, with: { brandSite: true } } },
  });

  const site = person?.organization.brandSite;

  if (
    !site?.claimedAt ||
    site.removedAt ||
    site.state !== "ready" ||
    (openingId && !site.paysJobPrep)
  ) {
    return false;
  }

  return Boolean(await findBrandSubscription({ db: client, now, organizationId }));
}

/**
 * The company that pays for a new or already written lesson, or null when nobody but the learner's
 * own plan or Zoonk does. Whether the bill has room is decided by the hold that follows.
 */
export async function findLessonSponsor({
  db: client = db,
  now,
  subject,
  userId,
}: SponsorQuery & { subject: ClaimSubject & { lessonId: string } }): Promise<Sponsor | null> {
  const held =
    subject.goalId === null ? null : await findLessonGoal(client, { ...subject, userId });

  const organizationId = held?.goal.organizationId;

  if (
    !held ||
    !organizationId ||
    !(await canPay(client, { now, openingId: held.goal.brandOpeningId, organizationId, userId }))
  ) {
    return null;
  }

  return { billsFinish: held.billsFinish, goalId: held.goal.id, organizationId, started: false };
}

/** The company that pays for help, a plan or anything else that isn't a lesson. */
export async function findWorkSponsor(query: SponsorQuery): Promise<Sponsor | null> {
  const { db: client = db, now, userId } = query;
  const started = await findStartedSponsor(client, query);

  const found = started
    ? { openingId: null, sponsor: started }
    : await findGoalSponsor(client, query);

  return found &&
    (await canPay(client, { ...found.sponsor, now, openingId: found.openingId, userId }))
    ? found.sponsor
    : null;
}

/**
 * For reads that show a lock or an offer: whether the company would pay if the person started
 * something now. Takes nothing.
 */
export async function findOpenSponsor(query: SponsorQuery): Promise<Sponsor | null> {
  const { db: client = db } = query;
  const sponsor = await findWorkSponsor(query);

  if (!sponsor) {
    return null;
  }

  const { organizationId } = sponsor;

  const [terms, held, period] = await Promise.all([
    readBillTerms(client, organizationId),
    listHeld(client, [organizationId]),
    client.query.brandPeriods.findFirst({
      orderBy: { startsAt: "desc" },
      where: { closedAt: { isNull: true }, organizationId },
    }),
  ]);

  const room = getRoom({ held, period: period ?? { settledMicros: 0n, usdRate: null }, terms });

  return room === null || room >= terms.startMicros ? sponsor : null;
}
