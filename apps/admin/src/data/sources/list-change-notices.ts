import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db } from "@zoonk/db";

const MAX_CHANGE_NOTICES = 50;

type ChangeNoticeOwner = "exam" | "source";

async function cachedListChangeNotices(owner: ChangeNoticeOwner, id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return db.query.sourceChangeNotices.findMany({
    limit: MAX_CHANGE_NOTICES,
    orderBy: { createdAt: "desc" },
    where: owner === "exam" ? { examBlueprintId: id } : { sourceId: id },
    with: { examBlueprint: { columns: { id: true, name: true } } },
  });
}

export type AdminChangeNotice = Awaited<ReturnType<typeof listChangeNotices>>[number];

export async function listChangeNotices({ id, owner }: { id: string; owner: ChangeNoticeOwner }) {
  return cachedListChangeNotices(owner, id);
}
