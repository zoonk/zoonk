import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

const MAX_PENDING_DELETIONS = 200;

export async function listPendingAccountDeletions() {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.orm.public.AccountDeletion.where({ analyticsRemovedAt: null })
    .orderBy([(row) => row.deletedAt.desc(), (row) => row.id.asc()])
    .limit(MAX_PENDING_DELETIONS)
    .all();
}
