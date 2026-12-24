import "server-only";
import { type Goal, prisma, related } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../../library/_utils/library-visibility";
import { getDefaultLessonMinutes } from "../../../library/lessons/lesson-minutes";
import { loadChapterNumbering } from "../../syllabus/_utils/chapter-numbers";

export async function loadChapterContent({ chapterId, goal }: { chapterId: string; goal: Goal }) {
  const visible = libraryRowsVisibleTo(goal.userId);

  const [chapter, rows, numbering] = await Promise.all([
    prisma.orm.public.Chapter.where(visible)
      .where({ id: chapterId })
      .select("id", "level", "title")
      .first(),
    prisma.orm.public.ChapterLesson.where({ chapterId })
      .where((row) => row.lesson.some(visible))
      .orderBy((row) => row.position.asc())
      .select("position")
      .include("lesson", (lesson) =>
        lesson
          .select(
            "contentStatus",
            "estimatedMinutes",
            "id",
            "identityKey",
            "setAsideAt",
            "summary",
            "targetLanguage",
            "title",
          )
          .include("skills", (skills) =>
            skills.orderBy((skill) => skill.createdAt.asc()).select("skillId"),
          ),
      )
      .all(),
    loadChapterNumbering(goal),
  ]);

  const lessons = rows.map((row) => {
    const lesson = related(row.lesson);

    return {
      ...lesson,
      estimatedMinutes: getDefaultLessonMinutes(lesson),
      skillIds: lesson.skills.map((skill) => skill.skillId),
    };
  });

  return { chapter, lessons, numbering };
}
