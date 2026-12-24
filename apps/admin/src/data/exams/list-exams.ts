import "server-only";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { examEditionSchema } from "@zoonk/core/library/exams/blueprint-contract";
import { and, countRows, prisma } from "@zoonk/db";

function readEditionYear(edition: unknown): number | null {
  return examEditionSchema.safeParse(edition).data?.year ?? null;
}

/** Counted for the page's exams in one query each. */
async function countExamRows(examIds: string[]) {
  const [goals, items] = await Promise.all([
    prisma.orm.public.Goal.where((goal) =>
      and(goal.examBlueprintId.in(examIds), trackedAnalyticsUserRelationWhere(goal)),
    )
      .groupBy("examBlueprintId")
      .aggregate((aggregate) => ({ count: aggregate.count() })),
    prisma.orm.public.Item.where((item) => item.examBlueprintId.in(examIds))
      .groupBy("examBlueprintId")
      .aggregate((aggregate) => ({ count: aggregate.count() })),
  ]);

  const goalsByExam = new Map(goals.map((row) => [row.examBlueprintId, row.count]));
  const itemsByExam = new Map(items.map((row) => [row.examBlueprintId, row.count]));

  return (examId: string) => ({
    goals: goalsByExam.get(examId) ?? 0,
    items: itemsByExam.get(examId) ?? 0,
  });
}

async function cachedListExams(limit: number, offset: number) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [exams, total] = await Promise.all([
    prisma.orm.public.ExamBlueprint.orderBy([
      (exam) => exam.name.asc(),
      (exam) => exam.language.asc(),
      (exam) => exam.id.asc(),
    ])
      .offset(offset)
      .limit(limit)
      .select(
        "board",
        "country",
        "edition",
        "examDate",
        "id",
        "language",
        "name",
        "nextCheckAt",
        "role",
      )
      .all(),
    countRows(prisma.orm.public.ExamBlueprint),
  ]);

  const counts = await countExamRows(exams.map((exam) => exam.id));

  return {
    exams: exams.map(({ edition, ...exam }) => ({
      ...exam,
      _count: counts(exam.id),
      editionYear: readEditionYear(edition),
    })),
    total,
  };
}

export type ListedExam = Awaited<ReturnType<typeof listExams>>["exams"][number];

export async function listExams({ limit, offset }: { limit: number; offset: number }) {
  return cachedListExams(limit, offset);
}
