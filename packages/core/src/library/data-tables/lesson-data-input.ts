import "server-only";
import { type NameDataParams } from "@zoonk/ai/tasks/data-tables/name-data";
import { type Lesson, prisma, related } from "@zoonk/db";
import { toLessonPromptContext } from "../lessons/_utils/lesson-prompt-context";

type LessonDataInput = Pick<Lesson, "ownerId" | "visibility"> & { prompt: NameDataParams };

export async function loadLessonDataInput(lessonId: string): Promise<LessonDataInput | null> {
  const lesson = await prisma.orm.public.Lesson.where({ id: lessonId })
    .select("canDo", "description", "language", "ownerId", "title", "visibility")
    .include("homeChapter", (chapter) =>
      chapter.select("title").include("homeCourse", (course) => course.select("country", "title")),
    )
    .include("skills", (tags) =>
      tags
        .orderBy([(tag) => tag.createdAt.asc(), (tag) => tag.skillId.asc()])
        .select("skillId")
        .include("skill", (skill) => skill.select("name")),
    )
    .first();

  if (!lesson) {
    return null;
  }

  return {
    ownerId: lesson.ownerId,
    prompt: {
      ...toLessonPromptContext({
        ...lesson,
        skills: lesson.skills.map(({ skill }) => ({ skill: related(skill) })),
      }),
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
    await prisma.orm.public.LessonDataTable.createAndCount(
      tableIds.map((dataTableId) => ({ dataTableId, lessonId })),
      { onConflict: "skip" },
    );
  }
}
