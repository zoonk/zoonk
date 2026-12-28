import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";
import { releaseFailedChapter } from "@zoonk/core/library/curriculum/release-failed-chapter";
import {
  attachOutlineChapter,
  finishOutlineChapter,
  planOutlineChapter,
} from "@zoonk/core/library/curriculum/save-outline-chapter";
import { resolveIdentity } from "../../_shared/library-identity";
import { saveLibraryLessons } from "../../_shared/library-lessons";

type Chapter = Omit<Parameters<typeof planOutlineChapter>[0], "keys">;

async function planChapterStep(input: Chapter) {
  "use step";
  return planOutlineChapter(input);
}

async function attachChapterStep(input: Parameters<typeof attachOutlineChapter>[0]) {
  "use step";
  return collectCourseContentTags(() => attachOutlineChapter(input));
}

async function finishChapterStep(input: Parameters<typeof finishOutlineChapter>[0]) {
  "use step";
  return collectCourseContentTags(() => finishOutlineChapter(input));
}

async function releaseChapterStep(input: Parameters<typeof releaseFailedChapter>[0]) {
  "use step";
  await releaseFailedChapter(input);
}

export async function saveChapter(input: Chapter) {
  const plan = await planChapterStep(input);

  const attached = await attachChapterStep({
    plan,
    resolution: await resolveIdentity(plan.identity),
  });

  const { chapterId, kept, lessons } = attached.value;

  try {
    const saved = lessons ? await saveLibraryLessons(lessons) : null;

    const done = await finishChapterStep({
      chapterId,
      kept,
      lessonIds: saved?.value ?? null,
      plan,
    });

    return {
      tags: [...new Set([...attached.tags, ...(saved?.tags ?? []), ...done.tags])],
      value: done.value,
    };
  } catch (error) {
    if (lessons) {
      await releaseChapterStep({
        chapterId,
        courseId: input.courseId,
        kept,
        workflowRunId: input.workflowRunId,
      });
    }

    throw error;
  }
}
