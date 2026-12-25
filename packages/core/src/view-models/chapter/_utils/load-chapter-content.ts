import "server-only";
import { type Goal, db } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../../library/_utils/library-visibility";
import { getDefaultLessonMinutes } from "../../../library/lessons/lesson-minutes";
import { loadChapterNumbering } from "../../syllabus/_utils/chapter-numbers";

export async function loadChapterContent({ chapterId, goal }: { chapterId: string; goal: Goal }) {
  const visible = libraryRowsVisibleTo(goal.userId);

  const [chapter, rows, numbering] = await Promise.all([
    db.query.chapters.findFirst({
      columns: { id: true, level: true, title: true },
      where: { ...visible, id: chapterId },
    }),
    db.query.chapterLessons.findMany({
      columns: {},
      orderBy: { position: "asc" },
      where: { chapterId, lesson: visible },
      with: {
        lesson: {
          columns: {
            contentStatus: true,
            estimatedMinutes: true,
            id: true,
            identityKey: true,
            setAsideAt: true,
            summary: true,
            targetLanguage: true,
            title: true,
          },
          with: { skills: { columns: { skillId: true }, orderBy: { createdAt: "asc" } } },
        },
      },
    }),
    loadChapterNumbering(goal),
  ]);

  const lessons = rows.map(({ lesson }) => ({
    ...lesson,
    estimatedMinutes: getDefaultLessonMinutes(lesson),
    skillIds: lesson.skills.map((skill) => skill.skillId),
  }));

  return { chapter, lessons, numbering };
}
