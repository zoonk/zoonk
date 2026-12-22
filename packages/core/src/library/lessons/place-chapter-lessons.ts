import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import {
  CHAPTER_ORGANIZATION_SELECT,
  LESSON_ORGANIZATION_SELECT,
  getContentOrganizationId,
} from "../_utils/content-organization";
import { assertPlacementVisibility } from "../_utils/placement-visibility";
import { lockPlanSourceWrite, writePlanInputs } from "../_utils/plan-input-write";
import { getChapterCacheTags } from "../chapters/chapter-cache-tags";
import { type ChapterTool } from "../chapters/chapter-tools";

export async function placeChapterLessons({
  chapterId,
  lessonIds,
  tools,
}: {
  chapterId: string;
  lessonIds: readonly string[];
  tools?: ChapterTool[];
}): Promise<void> {
  const [chapter, lessons] = await Promise.all([
    prisma.chapter.findUniqueOrThrow({
      select: { ...CHAPTER_ORGANIZATION_SELECT, ownerId: true, visibility: true },
      where: { id: chapterId },
    }),
    prisma.lesson.findMany({
      select: { ...LESSON_ORGANIZATION_SELECT, ownerId: true, visibility: true },
      where: { id: { in: [...lessonIds] } },
    }),
  ]);

  const container = { ...chapter, organizationId: getContentOrganizationId(chapter) };

  lessons.forEach((lesson) =>
    assertPlacementVisibility({
      child: { ...lesson, organizationId: getContentOrganizationId(lesson) },
      container,
    }),
  );

  await writePlanInputs(async (tx) => {
    await lockPlanSourceWrite(tx, { chapterIds: [chapterId], lessonIds });
    await placeChapterLessonsInTransaction(tx, { chapterId, lessonIds });

    if (tools) {
      await tx.chapter.update({ data: { tools }, where: { id: chapterId } });
    }
  });

  revalidateCourseContent(await getChapterCacheTags(chapterId));
}

export async function placeChapterLessonsInTransaction(
  tx: TransactionClient,
  { chapterId, lessonIds }: { chapterId: string; lessonIds: readonly string[] },
): Promise<void> {
  await tx.chapterLesson.deleteMany({ where: { chapterId } });

  await tx.chapterLesson.createMany({
    data: lessonIds.map((lessonId, position) => ({ chapterId, lessonId, position })),
  });
}
