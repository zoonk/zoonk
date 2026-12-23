import "server-only";
import { type NameDataParams } from "@zoonk/ai/tasks/data-tables/name-data";
import { type Lesson, prisma } from "@zoonk/db";
import { toLessonPromptContext } from "../lessons/_utils/lesson-prompt-context";

type LessonDataInput = Pick<Lesson, "ownerId" | "visibility"> & { prompt: NameDataParams };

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

  return {
    ownerId: lesson.ownerId,
    prompt: {
      ...toLessonPromptContext(lesson),
      country: lesson.homeChapter?.homeCourse?.country ?? undefined,
    },
    visibility: lesson.visibility,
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
