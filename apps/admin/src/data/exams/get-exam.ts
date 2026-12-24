import "server-only";
import { redactSourceTitle } from "@/data/sources/_utils/source-title";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";

export async function getExam(examBlueprintId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const exam = await prisma.orm.public.ExamBlueprint.where({ id: examBlueprintId })
    .include("changeNotices", (notices) => notices.count())
    .include("goals", (goals) => goals.where(trackedAnalyticsUserRelationWhere).count())
    .include("items", (items) => items.count())
    .include("skillGraphs", (graphs) =>
      graphs.select("generatedAt", "graph", "language", "model", "promptVersion"),
    )
    .include("source", (source) => source.select("id", "title", "visibility"))
    .first();

  if (!exam) {
    return null;
  }

  const { skillGraphs, ...row } = exam;

  // An exam has a graph per language its learners read; staff see the one in the notice's own.
  const noticeLanguage = getBaseLanguage(exam.language);

  const skillGraph =
    skillGraphs.find((graph) => graph.language === noticeLanguage) ?? skillGraphs[0] ?? null;

  return { ...row, skillGraph, source: exam.source ? redactSourceTitle(exam.source) : null };
}

export type AdminExam = NonNullable<Awaited<ReturnType<typeof getExam>>>;
