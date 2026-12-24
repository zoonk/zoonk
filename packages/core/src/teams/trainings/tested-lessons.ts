import "server-only";
import { prisma } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { findTeachableCourse } from "./find-teachable-course";
import { readLessonTexts } from "./points/lesson-text";

/** Far above a company's course of ten short lessons, and well inside what a writer reads. */
const MAX_CHARACTERS = 60_000;

type Test = {
  homeChapter: { homeCourse: { id: string } | null } | null;
  organizationId: string | null;
};

/**
 * What the lessons a test asks about say, screen by screen. In another language it's the first one's, whose lessons
 * are the same and are already written when the rest are on their way.
 */
export async function readTestedLessons({
  homeChapter,
  organizationId,
}: Test): Promise<string | undefined> {
  const courseId = homeChapter?.homeCourse?.id;

  if (!organizationId || !courseId) {
    return undefined;
  }

  const training = await systemDb(prisma, organizationId).teamsTraining.findFirst({
    include: { editions: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 1 } },
    where: { editions: { some: { courseId } } },
  });

  const course = await findTeachableCourse(prisma, {
    courseId: training?.editions[0]?.courseId ?? courseId,
    organizationId,
  });

  const texts = await readLessonTexts(
    prisma,
    course?.lessons.flatMap(({ id, isTest }) => (isTest ? [] : [id])) ?? [],
  );

  return texts
    .map(({ text, title }, index) => `${index + 1}. ${title}\n${text}`)
    .join("\n\n")
    .slice(0, MAX_CHARACTERS);
}
