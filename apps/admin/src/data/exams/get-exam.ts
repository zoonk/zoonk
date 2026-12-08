import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { redactSourceTitle } from "@/data/sources/_utils/source-title";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { prisma } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";

const cachedGetExam = cacheAdminData(async (examBlueprintId: string) => {
  const exam = await prisma.examBlueprint.findUnique({
    include: {
      _count: {
        select: {
          changeNotices: true,
          goals: { where: trackedAnalyticsUserRelationWhere },
          items: true,
        },
      },
      skillGraphs: {
        select: {
          generatedAt: true,
          graph: true,
          language: true,
          model: true,
          promptVersion: true,
        },
      },
      source: { select: { id: true, title: true, visibility: true } },
    },
    where: { id: examBlueprintId },
  });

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
