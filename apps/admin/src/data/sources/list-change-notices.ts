import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { listOf, prisma } from "@zoonk/db";

const MAX_CHANGE_NOTICES = 50;

type ChangeNoticeOwner = "exam" | "source";

async function cachedListChangeNotices(owner: ChangeNoticeOwner, id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const notices = await prisma.orm.public.SourceChangeNotice.where(
    owner === "exam" ? { examBlueprintId: id } : { sourceId: id },
  )
    .orderBy((notice) => notice.createdAt.desc())
    .limit(MAX_CHANGE_NOTICES)
    .include("examBlueprint", (exam) => exam.select("id", "name"))
    .all();

  return notices.map((notice) => ({ ...notice, fields: listOf(notice.fields) }));
}

export type AdminChangeNotice = Awaited<ReturnType<typeof listChangeNotices>>[number];

export async function listChangeNotices({ id, owner }: { id: string; owner: ChangeNoticeOwner }) {
  return cachedListChangeNotices(owner, id);
}
