import "server-only";
import { redactSourceTitle } from "@/data/sources/_utils/source-title";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db, eq, matching, tables } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";

export async function getExam(examBlueprintId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [exam, changeNotices, goals, items] = await Promise.all([
    db.query.examBlueprints.findFirst({
      where: { id: examBlueprintId },
      with: {
        skillGraphs: {
          columns: {
            generatedAt: true,
            graph: true,
            language: true,
            model: true,
            promptVersion: true,
          },
        },
        source: { columns: { id: true, title: true, visibility: true } },
      },
    }),
    db.$count(
      tables.sourceChangeNotices,
      eq(tables.sourceChangeNotices.examBlueprintId, examBlueprintId),
    ),
    db.$count(
      tables.goals,
      matching.goals({ examBlueprintId, ...trackedAnalyticsUserRelationWhere }),
    ),
    db.$count(tables.items, eq(tables.items.examBlueprintId, examBlueprintId)),
  ]);

  if (!exam) {
    return null;
  }

  const { skillGraphs, ...row } = exam;

  // An exam has a graph per language its learners read; staff see the one in the notice's own.
  const noticeLanguage = getBaseLanguage(exam.language);

  const skillGraph =
    skillGraphs.find((graph) => graph.language === noticeLanguage) ?? skillGraphs[0] ?? null;

  return {
    ...row,
    skillGraph,
    source: exam.source ? redactSourceTitle(exam.source) : null,
    totals: { changeNotices, goals, items },
  };
}

export type AdminExam = NonNullable<Awaited<ReturnType<typeof getExam>>>;
