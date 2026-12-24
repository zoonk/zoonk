import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

const MAX_PENDING_DELETIONS = 200;

export async function listPendingAccountDeletions() {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.accountDeletion.findMany({
    orderBy: [{ deletedAt: "desc" }, { id: "asc" }],
    take: MAX_PENDING_DELETIONS,
    where: { analyticsRemovedAt: null },
  });
}
