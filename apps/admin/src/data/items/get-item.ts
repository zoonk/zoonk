import "server-only";
import { redactSourceTitle } from "@/data/sources/_utils/source-title";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db, matching, tables } from "@zoonk/db";

export type AdminItem = NonNullable<Awaited<ReturnType<typeof getItem>>>;

export async function getItem(itemId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const item = await db.query.items.findFirst({
    where: { id: itemId },
    with: {
      answerExplanations: { orderBy: { createdAt: "desc" } },
      examBlueprint: { columns: { id: true, name: true } },
      sharedGrades: { orderBy: { createdAt: "desc" } },
      skill: { columns: { id: true, language: true, name: true } },
      source: { columns: { id: true, title: true, visibility: true } },
    },
  });

  return item ? { ...item, source: item.source ? redactSourceTitle(item.source) : null } : null;
}

export async function countOpenItemMistakes(itemId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return db.$count(
    tables.mistakes,
    matching.mistakes({ itemId, status: "open", ...trackedAnalyticsUserRelationWhere }),
  );
}
