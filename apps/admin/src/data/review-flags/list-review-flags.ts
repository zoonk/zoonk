import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

const MAX_OPEN_FLAGS = 200;

export type AdminReviewFlag = Awaited<ReturnType<typeof listOpenReviewFlags>>[number];

export async function listOpenReviewFlags() {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.contentReviewFlag.findMany({
    include: {
      item: { select: { content: true, format: true, id: true, sourceCitation: true } },
      lesson: { select: { id: true, title: true } },
      notice: {
        include: {
          examBlueprint: { select: { id: true, name: true } },
          source: { select: { id: true, title: true, url: true } },
        },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: MAX_OPEN_FLAGS,
    where: { status: "open" },
  });
}

export async function countOpenReviewFlags(target: { itemId: string } | { lessonId: string }) {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.contentReviewFlag.count({ where: { ...target, status: "open" } });
}
