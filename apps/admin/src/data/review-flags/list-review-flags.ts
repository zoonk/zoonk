import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { countRows, listOf, prisma, related } from "@zoonk/db";

const MAX_OPEN_FLAGS = 200;

export type AdminReviewFlag = Awaited<ReturnType<typeof listOpenReviewFlags>>[number];

export async function listOpenReviewFlags() {
  "use cache: private";
  await requireAdminRouteAccess();

  const flags = await prisma.orm.public.ContentReviewFlag.where({ status: "open" })
    .orderBy([(flag) => flag.createdAt.desc(), (flag) => flag.id.asc()])
    .limit(MAX_OPEN_FLAGS)
    .include("item", (item) => item.select("content", "format", "id", "sourceCitation"))
    .include("lesson", (lesson) => lesson.select("id", "title"))
    .include("notice", (notice) =>
      notice
        .include("examBlueprint", (exam) => exam.select("id", "name"))
        .include("source", (source) => source.select("id", "title", "url")),
    )
    .all();

  return flags.map((flag) => {
    const notice = related(flag.notice);

    return {
      ...flag,
      notice: { ...notice, fields: listOf(notice.fields), source: related(notice.source) },
    };
  });
}

export async function countOpenReviewFlags(target: { itemId: string } | { lessonId: string }) {
  "use cache: private";
  await requireAdminRouteAccess();

  return countRows(prisma.orm.public.ContentReviewFlag.where({ ...target, status: "open" }));
}
