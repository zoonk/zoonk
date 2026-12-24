import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { countRows, listOf, prisma, related } from "@zoonk/db";

const MAX_OPEN_FLAGS = 200;

const cachedListOpenReviewFlags = cacheAdminData(async () => {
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
});

export type AdminReviewFlag = Awaited<ReturnType<typeof listOpenReviewFlags>>[number];

export async function listOpenReviewFlags() {
  return cachedListOpenReviewFlags();
}

const cachedCountOpenReviewFlags = cacheAdminData(
  async (target: { itemId: string } | { lessonId: string }) =>
    countRows(prisma.orm.public.ContentReviewFlag.where({ ...target, status: "open" })),
);

export async function countOpenReviewFlags(target: { itemId: string } | { lessonId: string }) {
  return cachedCountOpenReviewFlags(target);
}
