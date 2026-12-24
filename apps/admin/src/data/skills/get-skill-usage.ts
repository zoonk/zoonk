import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { MasteryState, prisma, related } from "@zoonk/db";

export const MAX_SKILL_USAGE_ROWS = 50;

const cachedGetSkillUsage = cacheAdminData(async (skillId: string) => {
  const [lessons, chapters, items] = await Promise.all([
    prisma.orm.public.LessonSkill.where({ skillId })
      .orderBy((row) => row.createdAt.asc())
      .limit(MAX_SKILL_USAGE_ROWS)
      .select("lessonId")
      .include("lesson", (lesson) =>
        lesson.select("contentStatus", "id", "level", "title", "visibility"),
      )
      .all(),
    prisma.orm.public.ChapterSkill.where({ skillId })
      .orderBy((row) => row.createdAt.asc())
      .limit(MAX_SKILL_USAGE_ROWS)
      .select("chapterId")
      .include("chapter", (chapter) => chapter.select("id", "level", "title", "visibility"))
      .all(),
    prisma.orm.public.Item.where({ skillId })
      .orderBy((row) => row.createdAt.asc())
      .limit(MAX_SKILL_USAGE_ROWS)
      .select("content", "field", "format", "id", "language")
      .all(),
  ]);

  return {
    chapters: chapters.map((row) => related(row.chapter)),
    items,
    lessons: lessons.map((row) => related(row.lesson)),
  };
});

export async function getSkillUsage(skillId: string) {
  return cachedGetSkillUsage(skillId);
}

const cachedCountSkillLearnersByState = cacheAdminData(async (skillId: string) => {
  const rows = await prisma.orm.public.LearnerSkill.where({ skillId })
    .where(trackedAnalyticsUserRelationWhere)
    .groupBy("state")
    .aggregate((aggregate) => ({ count: aggregate.count() }));

  return Object.values(MasteryState).map((state) => ({
    count: rows.find((row) => row.state === state)?.count ?? 0,
    state,
  }));
});

/** Counts only: the learners themselves are personal data and live on their user pages. */
export async function countSkillLearnersByState(skillId: string) {
  return cachedCountSkillLearnersByState(skillId);
}
