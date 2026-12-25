import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getChapterCacheTags } from "../../library/chapters/chapter-cache-tags";
import { parseChapterTools } from "../../library/chapters/chapter-tools";
import { createKeyedLessons } from "../../library/curriculum/create-keyed-lessons";
import {
  lockChapterLessons,
  placeChapterLessonsInTransaction,
} from "../../library/lessons/place-chapter-lessons";
import { ACADEMY_CHAPTER_PREFIX } from "./answer-chapter";
import { type AnswerCourse } from "./answer-course";
import { type planAnswerChapter } from "./write-answer-course";

/**
 * Internal workflow bridge. Places the lessons a course's page promises, each its own: none is
 * matched to another course's, which could drop one or swap it. A run that another took over from
 * places nothing.
 */
export async function saveAcademyLessons({
  course: { chapterId, courseId },
  plan: { chapter, context },
  workflowRunId,
}: {
  course: AnswerCourse;
  plan: Awaited<ReturnType<typeof planAnswerChapter>>;
  workflowRunId: string;
}): Promise<string[]> {
  const prefix = `${ACADEMY_CHAPTER_PREFIX}${courseId}`;

  const created = await createKeyedLessons({
    chapter,
    chapterId,
    context,
    keys: { chapter: prefix, skill: (name) => `${prefix}:${normalizeString(name)}` },
  });

  const lessonIds = [...new Set(created.filter((id) => id !== null))];

  if (lessonIds.length !== chapter.lessons.length) {
    throw new Error("A course's page promises more lessons than were saved.");
  }

  await db.transaction(async (tx) => {
    await lockChapterLessons(tx, chapterId);

    const count =
      (
        await tx
          .update(tables.chapters)
          .set({ outlineStatus: "completed", tools: parseChapterTools(chapter.tools) })
          .where(
            matching.chapters({
              id: chapterId,
              outlineRunId: workflowRunId,
              outlineStatus: { in: ["running", "completed"] },
            }),
          )
      ).rowCount ?? 0;

    if (count === 0) {
      throw new Error("Another run is writing this course.");
    }

    await placeChapterLessonsInTransaction(tx, { chapterId, lessonIds });
  });

  revalidateCourseContent(await getChapterCacheTags(chapterId));
  return lessonIds;
}
