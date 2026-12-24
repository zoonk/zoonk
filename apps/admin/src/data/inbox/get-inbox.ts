import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { countClaimDisputes } from "@zoonk/core/brands/pages/claim-disputes";
import { countLawChanges } from "@zoonk/core/requirements/pages/law-pages";
import { listDisputedTakesForAdmin } from "@zoonk/core/spoken-takes/disputed-takes-admin";
import { countTeamsToDo } from "@zoonk/core/teams/staff/list-teams-customers";
import { prisma } from "@zoonk/db";

type InboxQueue = { count: number; oldest: Date | null };

const waiting = { _count: { id: true }, _min: { createdAt: true } } as const;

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
    lawChanges,
    teams,
  ] = await Promise.all([
    prisma.feedback.aggregate({ ...waiting, where: { status: "new" } }),
    listDisputedTakesForAdmin({ labelState: "unlabeled" }),
    prisma.contentFix.aggregate({ ...waiting, where: { status: "proposed" } }),
    prisma.contentReviewFlag.aggregate({ ...waiting, where: { status: "open" } }),
    prisma.accountDeletion.aggregate({
      _count: { id: true },
      _min: { deletedAt: true },
      where: { analyticsRemovedAt: null },
    }),
    countClaimDisputes(),
    countLawChanges(new Date()),
    countTeamsToDo(),
  ]);

  return {
    accountDeletions: {
      count: accountDeletions._count.id,
      oldest: accountDeletions._min.deletedAt,
    },
    contentFixes: { count: contentFixes._count.id, oldest: contentFixes._min.createdAt },
    // Unlabeled recordings are listed oldest dispute first.
    disputedRecordings:
      disputedRecordings.status === "ready"
        ? {
            count: disputedRecordings.total,
            oldest: disputedRecordings.takes[0]?.disputedAt ?? null,
          }
        : { count: 0, oldest: null },
    feedback: { count: feedback._count.id, oldest: feedback._min.createdAt },
    lawChanges,
    pageDisputes: { count: pageDisputes._count.id, oldest: pageDisputes._min.createdAt },
    sourceChanges: { count: sourceChanges._count.id, oldest: sourceChanges._min.createdAt },
    teams,
  } satisfies Record<string, InboxQueue>;
}

export type InboxQueueName = keyof Awaited<ReturnType<typeof getInbox>>;
