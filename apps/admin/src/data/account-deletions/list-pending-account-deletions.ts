import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { asc, db, desc } from "@zoonk/db";

const MAX_PENDING_DELETIONS = 200;

export async function listPendingAccountDeletions() {
  "use cache: private";
  await requireAdminRouteAccess();

  return db.query.accountDeletions.findMany({
    limit: MAX_PENDING_DELETIONS,
    orderBy: (row) => [desc(row.deletedAt), asc(row.id)],
    where: { analyticsRemovedAt: { isNull: true } },
  });
}
