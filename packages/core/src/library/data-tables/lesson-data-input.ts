import "server-only";
import { type NameDataParams } from "@zoonk/ai/tasks/data-tables/name-data";
import { type Lesson, asc, db, tables } from "@zoonk/db";
import { toLessonPromptContext } from "../lessons/_utils/lesson-prompt-context";

type LessonDataInput = Pick<Lesson, "ownerId" | "visibility"> & { prompt: NameDataParams };

export async function loadLessonDataInput(lessonId: string): Promise<LessonDataInput | null> {
  const lesson = await db.query.lessons.findFirst({
    columns: {
      canDo: true,
      description: true,
      language: true,
      ownerId: true,
      title: true,
      visibility: true,
    },
    where: { id: lessonId },
    with: {
      homeChapter: {
        columns: { title: true },
        with: { homeCourse: { columns: { country: true, title: true } } },
      },
      skills: {
        columns: {},
        orderBy: (row) => [asc(row.createdAt), asc(row.skillId)],
        with: { skill: { columns: { name: true } } },
      },
    },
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
    await db
      .insert(tables.lessonDataTables)
      .values(tableIds.map((dataTableId) => ({ dataTableId, lessonId })))
      .onConflictDoNothing();
  }
}
