import "server-only";
import { db, sql } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getAllowanceCacheTag } from "../cache/tags";
import { estimateCost } from "../entitlements/_utils/admit-sponsor";
import { evaluateUsage } from "../entitlements/_utils/evaluate-usage";
import { fitsGuestSpend, readGuestSpentMicros } from "../entitlements/_utils/guest-spend-budget";
import { getUsageCounts } from "../entitlements/_utils/usage-counts";
import { getUsageResets } from "../entitlements/_utils/usage-periods";
import { type UsageDecision } from "../entitlements/contract";
import { getRequestInstant } from "../learner/facts/request-instant";
import { readUsageTotals } from "../learner/facts/usage-totals";
import { countLessonsToWrite } from "../library/language/chapter-lesson-order";
import { type LessonOneHeld } from "../sessions/next-hold-contract";

/**
 * A guest's one new lesson, while the lesson asked for next can take its place: they haven't started
 * it, and it never moved before.
 */
export function movableGuestLesson({
  lessonId,
  userId,
}: {
  lessonId: string | null;
  userId: string;
}) {
  return sql`user_id = ${userId}::uuid AND kind = 'lesson_start' AND generated
    AND counted_at IS NULL AND released_at IS NULL
    AND target_id IS DISTINCT FROM ${lessonId}::uuid
    AND NOT EXISTS (
      SELECT 1 FROM usage_records AS released
      WHERE released.user_id = ${userId}::uuid AND released.kind = 'lesson_start'
        AND released.generated AND released.released_at IS NOT NULL
    )`;
}

type GuestLesson = { lessonId: string | null; organizationId: string | null; userId: string };

/** Who was already let write it: this learner, or another whose run they join. */
async function findAdmitted({ lessonId, userId }: Pick<GuestLesson, "lessonId" | "userId">) {
  if (!lessonId) {
    return { isBeingWritten: false, isOwn: false };
  }

  const admitted = {
    kind: "lessonStart",
    releasedAt: { isNull: true },
    targetId: lessonId,
  } as const;

  const [lesson, own, writing] = await Promise.all([
    db.query.lessons.findFirst({ columns: { contentStatus: true }, where: { id: lessonId } }),
    db.query.usageRecords.findFirst({ columns: { id: true }, where: { ...admitted, userId } }),
    db.query.usageRecords.findFirst({
      columns: { id: true },
      where: { ...admitted, generated: true },
    }),
  ]);

  return {
    isBeingWritten: lesson?.contentStatus !== "pending" || writing !== undefined,
    isOwn: own !== undefined,
  };
}

async function decide({
  asks,
  now,
  ...guest
}: GuestLesson & { asks: boolean; now: Date }): Promise<UsageDecision> {
  const { lessonId, organizationId, userId } = guest;

  const [totals, moved, pieces, spentMicros] = await Promise.all([
    readUsageTotals(userId, null),
    asks
      ? db.execute<{ id: string }>(
          sql`SELECT id FROM usage_records WHERE ${movableGuestLesson(guest)}`,
        )
      : null,
    asks && lessonId ? countLessonsToWrite(lessonId) : 1,
    asks ? readGuestSpentMicros(now, organizationId) : 0,
  ]);

  const work = { generated: asks, kind: "lessonStart" } as const;
  const costMicros = pieces * estimateCost({ company: organizationId !== null, ...work });
  const counts = getUsageCounts(totals, "lessonStart");
  const freed = moved?.rows.length ?? 0;

  const decision = evaluateUsage({
    ...work,
    costMicros,
    counts: {
      ...counts,
      generatedTotal: counts.generatedTotal - freed,
      total: counts.total - freed,
    },
    now,
    preparing: asks,
    tier: "guest",
  });

  return decision.status === "allowed" && asks && !fitsGuestSpend({ costMicros, spentMicros })
    ? { status: "signUpRequired" }
    : decision;
}

/** GET-only: nobody was let write it, neither this learner nor another. */
export async function isLessonUnasked(input: {
  lessonId: string;
  userId: string;
}): Promise<boolean> {
  const { isBeingWritten, isOwn } = await findAdmitted(input);
  return !isBeingWritten && !isOwn;
}

/** What the day's AI budgets refuse, theirs or the one all guests share, reads as a day's cap. */
function toHold({ decision, now }: { decision: UsageDecision; now: Date }): LessonOneHeld | null {
  if (decision.status === "allowed") {
    return null;
  }

  const cap =
    decision.status === "limitReached" && decision.limit.resource !== "aiSpend"
      ? decision.limit
      : null;

  return {
    limit: {
      availableAt: cap ? null : getUsageResets(now).day.toISOString(),
      limit: cap?.limit ?? 0,
      period: cap?.period ?? "day",
      resource: "lessonStart",
      tier: "guest",
    },
    playsReady: cap?.resource !== "lessonStart",
    status: "limitReached",
  };
}

/**
 * GET-only: what a guest who asks for this lesson would be told now, by the rules the ask itself
 * claims with, so no screen waits for one their run would be refused. `lessonId` is null while
 * nobody knows which it is, and `unasked` is true until someone is let write it.
 */
export async function readGuestLessonAsk(
  userId: string,
  organizationId: string | null,
  lessonId: string | null,
  written: boolean,
): Promise<{ hold: LessonOneHeld | null; unasked: boolean }> {
  "use cache: private";

  cacheTag(getAllowanceCacheTag(userId));

  const guest = { lessonId, organizationId, userId };

  const [now, { isBeingWritten, isOwn }] = await Promise.all([
    getRequestInstant(),
    findAdmitted(guest),
  ]);

  if (isOwn) {
    return { hold: null, unasked: false };
  }

  const unasked = !written && !isBeingWritten;
  const decision = await decide({ ...guest, asks: unasked, now });
  return { hold: toHold({ decision, now }), unasked };
}
