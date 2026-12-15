import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../../library/_utils/library-visibility";
import { getDefaultLessonMinutes } from "../../../library/lessons/lesson-minutes";
import { loadChapterNumbering } from "../../syllabus/_utils/chapter-numbers";

export async function loadChapterContent({ chapterId, goal }: { chapterId: string; goal: Goal }) {
  const visible = libraryRowsVisibleTo(goal.userId);

  const [chapter, rows, numbering] = await Promise.all([
    prisma.chapter.findFirst({
      select: { id: true, level: true, title: true },
      where: { ...visible, id: chapterId },
    }),
    prisma.chapterLesson.findMany({
      orderBy: { position: "asc" },
      select: {
        lesson: {
          select: {
            contentStatus: true,
            estimatedMinutes: true,
            id: true,
            identityKey: true,
            setAsideAt: true,
            skills: { orderBy: { createdAt: "asc" }, select: { skillId: true } },
            summary: true,
            targetLanguage: true,
            title: true,
          },
        },
      },
      where: { chapterId, lesson: visible },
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
