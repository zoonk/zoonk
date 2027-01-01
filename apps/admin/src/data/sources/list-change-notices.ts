import "server-only";
import { NAMED_EXAM } from "@/data/exams/_utils/named-exam";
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
    with: { examBlueprint: NAMED_EXAM },
  });
}

export type AdminChangeNotice = Awaited<ReturnType<typeof listChangeNotices>>[number];

export async function listChangeNotices({ id, owner }: { id: string; owner: ChangeNoticeOwner }) {
  return cachedListChangeNotices(owner, id);
}
