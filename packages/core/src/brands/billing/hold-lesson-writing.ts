import "server-only";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { listAskedLessonHolds, listOwnAsks } from "../../entitlements/_utils/admit-cover";
import { findLessonSponsor } from "../../entitlements/_utils/find-sponsor";
import { findPlus } from "../../plus/find-plus";
import { holdOwnLearning } from "../../teams/cover/hold-own-learning";
import { LESSON_HOLD_MICROS } from "./_utils/bill-amounts";
import { findHold, placeHolds } from "./holds";

/**
 * What the company somebody works for sets aside for a lesson of ours written ahead for their plan, before anybody
 * asked for it. Whoever asks decides who pays with that request, for whoever joins them too, so a start of anybody's
 * means it's decided: on a free plan, on a company whose month was full, or on Zoonk when a lesson is written again.
 */
async function holdLessonAhead(
  tx: TransactionClient,
  { goalId, lessonId, userId }: { goalId: string; lessonId: string; userId: string },
): Promise<string | null> {
  const asked = await tx.$count(
    tables.usageRecords,
    matching.usageRecords({ kind: "lessonStart", targetId: lessonId }),
  );

  if (asked > 0) {
    return null;
  }

  const now = new Date();
  const plus = await findPlus({ db: tx, now, subject: { goalId, lessonId }, userId });

  if (plus?.kind !== "company") {
    return null;
  }

  const held = await holdOwnLearning(tx, {
    asks: listOwnAsks({
      costMicros: LESSON_HOLD_MICROS,
      generated: true,
      kind: "lessonStart",
      targetId: lessonId,
    }),
    goalId,
    kind: "lessonStart",
    lessonId,
    now,
    organizationId: plus.organizationId,
    userId,
  });

  return held.status === "held" ? held.holdId : null;
}

/**
 * For the one run that claimed a lesson's writing: the hold its calls carry. A learner's request may
 * have placed it already; a lesson prepared ahead asks here, for the goal it's prepared for. Null
 * when no company pays. Ids must come from the run's own admission.
 */
export async function holdLessonWriting({
  goalId,
  isAhead = false,
  lessonId,
  userId,
}: {
  goalId?: string;
  /** Nobody asked for it: it's written for `goalId`'s plan, before its learner gets there. */
  isAhead?: boolean;
  lessonId: string;
  userId?: string;
}): Promise<string | null> {
  const placed = await findHold({ id: lessonId, work: "lesson" });

  // A rewrite nobody asked for is upkeep, so an earlier learner's hold never pays for it.
  if (placed) {
    return userId || !placed.settledAt ? placed.id : null;
  }

  // Whoever's request was admitted pays, also when somebody who joined them, a guest included, got here first.
  const [asked] = await listAskedLessonHolds(db, lessonId);

  if (asked || !userId) {
    return asked?.id ?? null;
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
    return goalId && isAhead
      ? db.transaction((tx) => holdLessonAhead(tx, { goalId, lessonId, userId }))
      : null;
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
