import "server-only";
import { type Filter, type TransactionClient, and, jsonAt, or, prisma, related } from "@zoonk/db";
import { readAiPrice } from "../../brands/billing/_utils/ai-price";
import { NEW_LESSON_MICROS } from "../../brands/billing/_utils/bill-amounts";
import { getRoom, readLimit } from "../../brands/billing/_utils/period";
import { findBrandSubscription } from "../../brands/sites/subscription";

/**
 * What a claim is for. Both ids are the client's word until this file checks them. A null goal says
 * the lesson is for none; without one, any of the person's goals that holds the lesson counts.
 */
export type ClaimSubject = { goalId?: string | null; lessonId?: string | null };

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
function heldLesson({
  lessonId,
  userId,
}: {
  lessonId: string;
  userId: string;
}): Filter<"PlanItem"> {
  return (row, tools) =>
    and(
      row.lessonId.eq(lessonId),
      or(
        row.lesson.some((lesson) =>
          and(lesson.organizationId.isNotNull(), lesson.ownerId.isNull()),
        ),
        and(jsonAt(tools, row.facts, ["firstStop"]).eq(true), row.lesson.some({ ownerId: userId })),
      ),
    );
}

/**
 * The person's goal with a company whose plan holds the lesson. A goal they opened it from must be
 * that one, so a company never pays for a lesson studied for something else.
 */
async function findLessonGoal(
  db: TransactionClient,
  { goalId, lessonId, userId }: { goalId?: string | null; lessonId: string; userId: string },
) {
  const items = await db.orm.public.PlanItem.where(heldLesson({ lessonId, userId }))
    .where((row) =>
      row.plan.some((plan) =>
        plan.goal.some((goal) =>
          and(
            goal.organizationId.isNotNull(),
            goal.userId.eq(userId),
            ...(goalId === null || goalId === undefined ? [] : [goal.id.eq(goalId)]),
          ),
        ),
      ),
    )
    .select("id")
    .include("lesson", (lesson) => lesson.select("organizationId", "ownerId"))
    .include("plan", (plan) => plan.select("id").include("goal"))
    .all();

  const held = items
    .map(({ lesson, plan }) => ({ goal: related(plan).goal, lesson }))
    .find(
      ({ goal, lesson }) =>
        lesson?.ownerId === userId || lesson?.organizationId === goal.organizationId,
    );

  return held ? { billsFinish: !held.lesson?.ownerId, goal: held.goal } : null;
}

async function findStartedSponsor(
  db: TransactionClient,
  { subject, userId }: Pick<SponsorQuery, "subject" | "userId">,
): Promise<Sponsor | null> {
  const lessonId = subject?.lessonId;

  const start = lessonId
    ? await db.orm.public.UsageRecord.where({ kind: "lessonStart", targetId: lessonId, userId })
        .select("countedAt", "sponsorOrganizationId")
        .first()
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
  db: TransactionClient,
  { organizationId, subject, userId }: SponsorQuery,
): Promise<{ openingId: string | null; sponsor: Sponsor } | null> {
  const goal = subject?.goalId
    ? await db.orm.public.Goal.where({ id: subject.goalId, userId }).first()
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
  db: TransactionClient,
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

  const person = await db.orm.public.BrandPerson.where({ organizationId, userId })
    .where((row) => and(row.consentedAt.isNotNull(), row.user.some({ isAnonymous: false })))
    .select("organizationId")
    .include("organization", (organization) => organization.select("id").include("brandSite"))
    .first();

  const site = person?.organization?.brandSite;

  if (!site?.claimedAt || site.removedAt || (openingId && !site.paysJobPrep)) {
    return false;
  }

  return Boolean(await findBrandSubscription({ db, now, organizationId }));
}

/**
 * The company that pays for a new or already written lesson, or null when nobody but the learner's
 * own plan or Zoonk does. Whether the bill has room is decided by the hold that follows.
 */
export async function findLessonSponsor({
  db = prisma,
  now,
  subject,
  userId,
}: SponsorQuery & { subject: ClaimSubject & { lessonId: string } }): Promise<Sponsor | null> {
  const held = subject.goalId === null ? null : await findLessonGoal(db, { ...subject, userId });

  const organizationId = held?.goal.organizationId;

  if (
    !held ||
    !organizationId ||
    !(await canPay(db, { now, openingId: held.goal.brandOpeningId, organizationId, userId }))
  ) {
    return null;
  }

  return { billsFinish: held.billsFinish, goalId: held.goal.id, organizationId, started: false };
}

/** The company that pays for help, a plan or anything else that isn't a lesson. */
export async function findWorkSponsor(query: SponsorQuery): Promise<Sponsor | null> {
  const { db = prisma, now, userId } = query;
  const started = await findStartedSponsor(db, query);

  const found = started ? { openingId: null, sponsor: started } : await findGoalSponsor(db, query);

  return found && (await canPay(db, { ...found.sponsor, now, openingId: found.openingId, userId }))
    ? found.sponsor
    : null;
}

/**
 * For reads that show a lock or an offer: whether the company would pay if the person started
 * something now. Takes nothing.
 */
export async function findOpenSponsor(query: SponsorQuery): Promise<Sponsor | null> {
  const { db = prisma } = query;
  const sponsor = await findWorkSponsor(query);

  if (!sponsor) {
    return null;
  }

  const { organizationId } = sponsor;

  const [limit, period] = await Promise.all([
    readLimit(db, organizationId),
    db.orm.public.BrandPeriod.where({ closedAt: null, organizationId })
      .orderBy((row) => row.startsAt.desc())
      .first(),
  ]);

  const room = getRoom({ limit, period: period ?? { reservedMicros: 0n, settledMicros: 0n } });
  return room === null || room >= NEW_LESSON_MICROS ? sponsor : null;
}
