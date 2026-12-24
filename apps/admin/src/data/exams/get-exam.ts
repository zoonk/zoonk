import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { redactSourceTitle } from "@/data/sources/_utils/source-title";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { prisma } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";

const cachedGetExam = cacheAdminData(async (examBlueprintId: string) => {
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
});

export async function getExam(examBlueprintId: string) {
  return cachedGetExam(examBlueprintId);
}

export type AdminExam = NonNullable<Awaited<ReturnType<typeof getExam>>>;
