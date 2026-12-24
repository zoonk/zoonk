import "server-only";
import { redactSourceTitle } from "@/data/sources/_utils/source-title";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";

export async function getExam(examBlueprintId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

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
}

export type AdminExam = NonNullable<Awaited<ReturnType<typeof getExam>>>;
