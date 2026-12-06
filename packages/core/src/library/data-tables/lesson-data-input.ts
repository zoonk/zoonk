import "server-only";
import { type NameDataParams } from "@zoonk/ai/tasks/data-tables/name-data";
import { prisma } from "@zoonk/db";

type LessonDataInput = { prompt: NameDataParams; ownerId: string | null };

export async function loadLessonDataInput(lessonId: string): Promise<LessonDataInput | null> {
  const lesson = await prisma.lesson.findUnique({
    select: {
      canDo: true,
      description: true,
      homeChapter: {
        select: { homeCourse: { select: { country: true, title: true } }, title: true },
      },
      language: true,
      ownerId: true,
      skills: {
        orderBy: [{ createdAt: "asc" }, { skillId: "asc" }],
        select: { skill: { select: { name: true } } },
      },
      title: true,
      visibility: true,
    },
    where: { id: lessonId },
  });

  if (!lesson) {
    return null;
  }

  const chapter = lesson.homeChapter;
  const course = chapter?.homeCourse;

  return {
    ownerId: lesson.ownerId,
    prompt: {
      chapterTitle: chapter?.title,
      country: course?.country ?? undefined,
      courseTitle: course?.title ?? chapter?.title ?? lesson.title,
      isPrivate: lesson.visibility === "private",
      language: lesson.language,
      lessonCanDo: lesson.canDo ?? undefined,
      lessonDescription: lesson.description,
      lessonTitle: lesson.title,
      skills: lesson.skills.map(({ skill }) => skill.name),
    },
  };
}

export async function linkLessonDataTables({
  lessonId,
  tableIds,
}: {
  lessonId: string;
  tableIds: readonly string[];
}): Promise<void> {
  if (tableIds.length > 0) {
    await prisma.lessonDataTable.createMany({
      data: tableIds.map((dataTableId) => ({ dataTableId, lessonId })),
      skipDuplicates: true,
    });
  }
}
