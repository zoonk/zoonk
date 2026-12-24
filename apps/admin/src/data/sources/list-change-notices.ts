import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

const MAX_CHANGE_NOTICES = 50;

type ChangeNoticeOwner = "exam" | "source";

async function cachedListChangeNotices(owner: ChangeNoticeOwner, id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.sourceChangeNotice.findMany({
    include: { examBlueprint: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
    take: MAX_CHANGE_NOTICES,
    where: owner === "exam" ? { examBlueprintId: id } : { sourceId: id },
  });
}

export type AdminChangeNotice = Awaited<ReturnType<typeof listChangeNotices>>[number];

export async function listChangeNotices({ id, owner }: { id: string; owner: ChangeNoticeOwner }) {
  return cachedListChangeNotices(owner, id);
}
