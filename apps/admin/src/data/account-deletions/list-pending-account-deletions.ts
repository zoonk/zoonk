import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { prisma } from "@zoonk/db";

const MAX_PENDING_DELETIONS = 200;

export const listPendingAccountDeletions = cacheAdminData(async () =>
  prisma.orm.public.AccountDeletion.where({ analyticsRemovedAt: null })
    .orderBy([(row) => row.deletedAt.desc(), (row) => row.id.asc()])
    .limit(MAX_PENDING_DELETIONS)
    .all(),
);
