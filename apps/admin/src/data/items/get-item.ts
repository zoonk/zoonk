import "server-only";
import { redactSourceTitle } from "@/data/sources/_utils/source-title";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

export type AdminItem = NonNullable<Awaited<ReturnType<typeof getItem>>>;

export async function getItem(itemId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const item = await prisma.item.findUnique({
    include: {
      answerExplanations: { orderBy: { createdAt: "desc" } },
      examBlueprint: { select: { id: true, name: true } },
      skill: { select: { id: true, language: true, name: true } },
      source: { select: { id: true, title: true, visibility: true } },
    },
    where: { id: itemId },
  });

  return item ? { ...item, source: item.source ? redactSourceTitle(item.source) : null } : null;
}

export async function countItemMistakes(itemId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const rows = await prisma.mistake.groupBy({
    _count: { id: true },
    by: ["status"],
    where: { itemId, ...trackedAnalyticsUserRelationWhere },
  });

  const countStatus = (status: "fixed" | "open") =>
    rows.find((row) => row.status === status)?._count.id ?? 0;

  return { fixed: countStatus("fixed"), open: countStatus("open") };
}
