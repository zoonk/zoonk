import "server-only";
import { NAMED_EXAM } from "@/data/exams/_utils/named-exam";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { OPEN_REVIEW_FLAG } from "@zoonk/core/library/review-flags/open-review-flag";
import { asc, db, desc, matching, tables } from "@zoonk/db";

const MAX_OPEN_FLAGS = 200;

export type AdminReviewFlag = Awaited<ReturnType<typeof listOpenReviewFlags>>[number];

export async function listOpenReviewFlags() {
  "use cache: private";
  await requireAdminRouteAccess();

  return db.query.contentReviewFlags.findMany({
    limit: MAX_OPEN_FLAGS,
    orderBy: (row) => [desc(row.createdAt), asc(row.id)],
    where: OPEN_REVIEW_FLAG,
    with: {
      item: { columns: { content: true, format: true, id: true, sourceCitation: true } },
      lesson: { columns: { id: true, title: true } },
      notice: {
        with: {
          examBlueprint: NAMED_EXAM,
          source: { columns: { id: true, title: true, url: true } },
        },
      },
    },
  });
}

export async function countOpenReviewFlags(target: { itemId: string } | { lessonId: string }) {
  "use cache: private";
  await requireAdminRouteAccess();

  return db.$count(
    tables.contentReviewFlags,
    matching.contentReviewFlags({ ...OPEN_REVIEW_FLAG, ...target }),
  );
}
