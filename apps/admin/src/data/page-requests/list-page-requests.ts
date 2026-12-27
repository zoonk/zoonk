import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type PageRequestKind, db } from "@zoonk/db";

/** What staff asked for that isn't a page yet, newest first; a page that's up is in the list itself. */
export async function listPageRequests(kind: PageRequestKind) {
  "use cache: private";
  await requireAdminRouteAccess();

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
    where: { kind, state: { ne: "ready" } },
  });
}

export type ListedPageRequest = Awaited<ReturnType<typeof listPageRequests>>[number];
