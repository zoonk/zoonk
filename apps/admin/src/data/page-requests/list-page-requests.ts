import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { type PageRequestKind, db } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";

const READY_DAYS = 2;

/**
 * What staff asked for lately, newest first. A finished page stays a couple of days with its link:
 * the list below sorts by the exam's official name, which can be another than the one staff typed.
 */
export async function listPageRequests(kind: PageRequestKind) {
  "use cache: private";
  await requireAdminRouteAccess();

  const now = await getRequestInstant();

  return db.query.pageRequests.findMany({
    columns: {
      country: true,
      id: true,
      kind: true,
      language: true,
      name: true,
      noticeUrl: true,
      owedAt: true,
      state: true,
    },
    orderBy: { updatedAt: "desc" },
    where: {
      OR: [
        { state: { ne: "ready" } },
        { updatedAt: { gt: new Date(now.getTime() - READY_DAYS * MS_PER_DAY) } },
      ],
      kind,
    },
    with: {
      course: {
        columns: { examBlueprintId: true, id: true, language: true, slug: true, title: true },
      },
    },
  });
}

export type ListedPageRequest = Awaited<ReturnType<typeof listPageRequests>>[number];
