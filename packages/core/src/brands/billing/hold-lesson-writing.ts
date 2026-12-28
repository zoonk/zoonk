import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { findOwnHold, holdOwnAgain } from "../../entitlements/_utils/admit-cover";
import { findLessonSponsor } from "../../entitlements/_utils/find-sponsor";
import { findPlus } from "../../plus/find-plus";
import { LESSON_HOLD_MICROS } from "./_utils/bill-amounts";
import { findHold, placeHolds } from "./holds";

type OwnLesson = { goalId?: string; lessonId: string; userId: string };

/** The start this writing was admitted for. One at a time stands for a lesson, and it ends when its writing fails. */
function findAdmitted(tx: TransactionClient, lessonId: string) {
  return tx.query.usageRecords.findFirst({
    columns: { sponsorOrganizationId: true, userId: true },
    orderBy: { id: "desc" },
    where: {
      generated: true,
      kind: "lessonStart",
      releasedAt: { isNull: true },
      targetId: lessonId,
    },
  });
}

/**
 * What the company somebody works for sets aside for a lesson of ours they picked alone. Whoever's start was admitted
 * says who pays, also when somebody who joined them got here first, or when an earlier try that failed was on another
 * company's bill. Its request placed the hold already, unless this run was started again or writes ahead for a goal.
 * One on their own free plan, as when the company's month was full, never comes to its bill.
 */
async function holdOwnLesson(
  tx: TransactionClient,
  { goalId, lessonId, userId: askedById }: OwnLesson,
): Promise<string | null> {
  const now = new Date();
  const admitted = await findAdmitted(tx, lessonId);
  const userId = admitted?.userId ?? askedById;

  const organizationId = admitted
    ? admitted.sponsorOrganizationId
    : await findOwnCompany(tx, { goalId, lessonId, now, userId });

  if (!organizationId) {
    return null;
  }

  const use = { kind: "lessonStart" as const, organizationId, targetId: lessonId, userId };
  const open = await findOwnHold(tx, use);

  if (open) {
    return open.id;
  }

  const held = await holdOwnAgain(tx, {
    ...use,
    costMicros: LESSON_HOLD_MICROS,
    goalId: userId === askedById ? goalId : null,
    lessonId,
    now,
    started: admitted !== undefined,
  });

  return held.status === "held" ? held.holdId : null;
}

/** For a lesson nobody asked for yet, written ahead for their goal. */
async function findOwnCompany(
  tx: TransactionClient,
  { goalId, lessonId, now, userId }: OwnLesson & { now: Date },
): Promise<string | null> {
  const plus = await findPlus({ db: tx, now, subject: { goalId, lessonId }, userId });
  return plus?.kind === "company" ? plus.organizationId : null;
}

/**
 * For the one run that claimed a lesson's writing: the hold its calls carry. A learner's request may
 * have placed it already; a lesson prepared ahead asks here, for the goal it's prepared for. Null
 * when no company pays. Ids must come from the run's own admission.
 */
export async function holdLessonWriting({
  goalId,
  lessonId,
  userId,
}: {
  goalId?: string;
  lessonId: string;
  userId?: string;
}): Promise<string | null> {
  const placed = await findHold({ id: lessonId, work: "lesson" });

  // A rewrite nobody asked for is upkeep, so an earlier learner's hold never pays for it.
  if (placed) {
    return userId || !placed.settledAt ? placed.id : null;
  }

  if (!userId) {
    return null;
  }

  const now = new Date();

  const user = await db.query.users.findFirst({
    columns: { isAnonymous: true },
    where: { id: userId },
  });

  if (!user || user.isAnonymous) {
    return null;
  }

  const sponsor = goalId
    ? await findLessonSponsor({ now, subject: { goalId, lessonId }, userId })
    : null;

  if (!sponsor) {
    return db.transaction((tx) => holdOwnLesson(tx, { goalId, lessonId, userId }));
  }

  const held = await db.transaction((tx) =>
    placeHolds(tx, {
      asks: [{ id: lessonId, micros: LESSON_HOLD_MICROS, work: "lesson" }],
      goalId,
      lessonId,
      now,
      organizationId: sponsor.organizationId,
      userId,
    }),
  );

  return held?.status === "held" ? (held.ids[0] ?? null) : null;
}
