import "server-only";
import { prisma } from "@zoonk/db";
import { stepsOfVersion } from "../../library/lessons/lesson-versions";
import { playableStep } from "./lesson-rows";

export function findLessonToPlay(lessonId: string, version: number | null) {
  return prisma.orm.public.Lesson.where({ id: lessonId })
    .select(
      "canDo",
      "contentStatus",
      "description",
      "id",
      "language",
      "level",
      "organizationId",
      "ownerId",
      "sentenceOrdersAttempts",
      "summary",
      "targetLanguage",
      "title",
      "visibility",
    )
    .include("homeChapter", (chapter) => chapter.select("id", "title"))
    .include("skills", (skills) =>
      skills
        .orderBy((row) => row.createdAt.asc())
        .select("skillId")
        .include("skill", (skill) => skill.select("id", "name")),
    )
    .include("steps", (steps) =>
      steps
        .where(stepsOfVersion(version))
        .orderBy((step) => step.position.asc())
        .with(playableStep),
    )
    .first();
}

export type LessonToPlay = NonNullable<Awaited<ReturnType<typeof findLessonToPlay>>>;
