import "server-only";
import { WAITING_STAFF_FIXES } from "@/data/content-fixes/_utils/staff-fixes";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { countClaimDisputes } from "@zoonk/core/brands/pages/claim-disputes";
import { OPEN_REVIEW_FLAG } from "@zoonk/core/library/review-flags/open-review-flag";
import { countOpenReports } from "@zoonk/core/people/safety/staff-reports";
import { countLawChanges } from "@zoonk/core/requirements/pages/law-pages";
import { countSchoolsToDo } from "@zoonk/core/schools/staff/list-customers";
import { listDisputedTakesForAdmin } from "@zoonk/core/spoken-takes/disputed-takes-admin";
import { countTeamsToDo } from "@zoonk/core/teams/staff/list-teams-customers";
import { count, db, eq, foundRow, isNull, matching, min, tables } from "@zoonk/db";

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
    reports,
    lawChanges,
    teams,
    schools,
  ] = await Promise.all([
    db
      .select({ count: count(), oldest: min(tables.feedback.createdAt) })
      .from(tables.feedback)
      .where(eq(tables.feedback.status, "new"))
      .then(foundRow),
    listDisputedTakesForAdmin({ labelState: "unlabeled" }),
    db
      .select({ count: count(), oldest: min(tables.contentFixes.createdAt) })
      .from(tables.contentFixes)
      .where(matching.contentFixes(WAITING_STAFF_FIXES))
      .then(foundRow),
    db
      .select({ count: count(), oldest: min(tables.contentReviewFlags.createdAt) })
      .from(tables.contentReviewFlags)
      .where(matching.contentReviewFlags(OPEN_REVIEW_FLAG))
      .then(foundRow),
    db
      .select({ count: count(), oldest: min(tables.accountDeletions.deletedAt) })
      .from(tables.accountDeletions)
      .where(isNull(tables.accountDeletions.analyticsRemovedAt))
      .then(foundRow),
    countClaimDisputes(),
    countOpenReports(),
    countLawChanges(new Date()),
    countTeamsToDo(),
    countSchoolsToDo(),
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
    lawChanges,
    pageDisputes,
    reports,
    schools,
    sourceChanges,
    teams,
  } satisfies Record<string, InboxQueue>;
}

export type InboxQueueName = keyof Awaited<ReturnType<typeof getInbox>>;
