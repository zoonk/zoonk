import "server-only";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { MasteryState, count, db, matching, tables } from "@zoonk/db";

export const MAX_SKILL_USAGE_ROWS = 50;

export async function getSkillUsage(skillId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [lessons, chapters, items] = await Promise.all([
    db.query.lessonSkills.findMany({
      columns: {},
      limit: MAX_SKILL_USAGE_ROWS,
      orderBy: { createdAt: "asc" },
      where: { skillId },
      with: {
        lesson: {
          columns: {
            contentStatus: true,
            id: true,
            level: true,
            setAsideAt: true,
            title: true,
            visibility: true,
          },
        },
      },
    }),
    db.query.chapterSkills.findMany({
      columns: {},
      limit: MAX_SKILL_USAGE_ROWS,
      orderBy: { createdAt: "asc" },
      where: { skillId },
      with: { chapter: { columns: { id: true, level: true, title: true, visibility: true } } },
    }),
    db.query.items.findMany({
      columns: { content: true, field: true, format: true, id: true, language: true },
      limit: MAX_SKILL_USAGE_ROWS,
      orderBy: { createdAt: "asc" },
      where: { skillId },
    }),
  ]);

  return {
    chapters: chapters.map((row) => row.chapter),
    items,
    lessons: lessons.map((row) => row.lesson),
  };
}

/** Counts only: the learners themselves are personal data and live on their user pages. */
export async function countSkillLearnersByState(skillId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const rows = await db
    .select({ state: tables.learnerSkills.state, total: count() })
    .from(tables.learnerSkills)
    .where(matching.learnerSkills({ skillId, ...trackedAnalyticsUserRelationWhere }))
    .groupBy(tables.learnerSkills.state);

  return Object.values(MasteryState).map((state) => ({
    count: rows.find((row) => row.state === state)?.total ?? 0,
    state,
  }));
}
