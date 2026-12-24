import "server-only";
import { redactSourceTitle } from "@/data/sources/_utils/source-title";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma, related } from "@zoonk/db";

export type AdminItem = NonNullable<Awaited<ReturnType<typeof getItem>>>;

export async function getItem(itemId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const item = await prisma.orm.public.Item.where({ id: itemId })
    .include("answerExplanations", (explanations) =>
      explanations.orderBy((explanation) => explanation.createdAt.desc()),
    )
    .include("examBlueprint", (exam) => exam.select("id", "name"))
    .include("skill", (skill) => skill.select("id", "language", "name"))
    .include("source", (source) => source.select("id", "title", "visibility"))
    .first();

  return item
    ? {
        ...item,
        skill: related(item.skill),
        source: item.source ? redactSourceTitle(item.source) : null,
      }
    : null;
}

export async function countItemMistakes(itemId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const rows = await prisma.orm.public.Mistake.where({ itemId })
    .where(trackedAnalyticsUserRelationWhere)
    .groupBy("status")
    .aggregate((aggregate) => ({ count: aggregate.count() }));

  const countStatus = (status: "fixed" | "open") =>
    rows.find((row) => row.status === status)?.count ?? 0;

  return { fixed: countStatus("fixed"), open: countStatus("open") };
}
