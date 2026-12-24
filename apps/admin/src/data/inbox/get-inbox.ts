import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { countClaimDisputes } from "@zoonk/core/brands/pages/claim-disputes";
import { listDisputedTakesForAdmin } from "@zoonk/core/spoken-takes/disputed-takes-admin";
import { prisma } from "@zoonk/db";

type InboxQueue = { count: number; oldest: Date | null };

/**
 * How much waits in each queue, and since when. The sidebar and Home both read it, once per
 * request.
 */
export async function getInbox() {
  "use cache: private";
  await requireAdminRouteAccess();

  const [
    feedback,
    disputedRecordings,
    contentFixes,
    sourceChanges,
    accountDeletions,
    pageDisputes,
  ] = await Promise.all([
    prisma.orm.public.Feedback.where({ status: "new" }).aggregate((aggregate) => ({
      count: aggregate.count(),
      oldest: aggregate.min("createdAt"),
    })),
    listDisputedTakesForAdmin({ labelState: "unlabeled" }),
    prisma.orm.public.ContentFix.where({ status: "proposed" }).aggregate((aggregate) => ({
      count: aggregate.count(),
      oldest: aggregate.min("createdAt"),
    })),
    prisma.orm.public.ContentReviewFlag.where({ status: "open" }).aggregate((aggregate) => ({
      count: aggregate.count(),
      oldest: aggregate.min("createdAt"),
    })),
    prisma.orm.public.AccountDeletion.where({ analyticsRemovedAt: null }).aggregate(
      (aggregate) => ({ count: aggregate.count(), oldest: aggregate.min("deletedAt") }),
    ),
    countClaimDisputes(),
  ]);

  return {
    accountDeletions,
    contentFixes,
    // Unlabeled recordings are listed oldest dispute first.
    disputedRecordings:
      disputedRecordings.status === "ready"
        ? {
            count: disputedRecordings.total,
            oldest: disputedRecordings.takes[0]?.disputedAt ?? null,
          }
        : { count: 0, oldest: null },
    feedback,
    pageDisputes,
    sourceChanges,
  } satisfies Record<string, InboxQueue>;
}

export type InboxQueueName = keyof Awaited<ReturnType<typeof getInbox>>;
