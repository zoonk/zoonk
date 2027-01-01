import {
  findCourseTarget,
  findGoalCourse,
} from "@zoonk/core/brands/written-courses/find-course-target";
import { countUnreadDocuments, pickPages } from "@zoonk/core/brands/written-courses/pick-pages";
import {
  claimWrittenCourse,
  finishWrittenCourse,
  planWrittenChapter,
} from "@zoonk/core/brands/written-courses/save-written-course";
import {
  findCultureTarget,
  listPlacedLessons,
  writeLessons,
} from "@zoonk/core/brands/written-courses/write-lessons";
import { ensureWrittenCourse } from "@zoonk/core/brands/written-courses/written-course";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";
import {
  attachOutlineChapter,
  finishOutlineChapter,
} from "@zoonk/core/library/curriculum/save-outline-chapter";

export async function ensureWrittenCourseStep(input: Parameters<typeof ensureWrittenCourse>[0]) {
  "use step";
  return ensureWrittenCourse(input);
}

export async function findCourseTargetStep(courseId: string) {
  "use step";
  return findCourseTarget(courseId);
}

export async function countUnreadDocumentsStep(courseId: string) {
  "use step";
  return countUnreadDocuments(courseId);
}

export async function claimWrittenCourseStep(input: Parameters<typeof claimWrittenCourse>[0]) {
  "use step";
  return claimWrittenCourse(input);
}

export async function findCultureTargetStep(input: Parameters<typeof findCultureTarget>[0]) {
  "use step";
  return findCultureTarget(input);
}

export async function listPlacedLessonsStep(input: Parameters<typeof listPlacedLessons>[0]) {
  "use step";
  return listPlacedLessons(input);
}

export async function pickPagesStep(input: Parameters<typeof pickPages>[0]) {
  "use step";
  return pickPages(input);
}

export async function writeLessonsStep(input: Parameters<typeof writeLessons>[0]) {
  "use step";
  return writeLessons(input);
}

export async function planWrittenChapterStep(input: Parameters<typeof planWrittenChapter>[0]) {
  "use step";
  return planWrittenChapter(input);
}

export async function attachWrittenChapterStep({
  chapterId,
  plan,
}: {
  chapterId: string;
  plan: Parameters<typeof attachOutlineChapter>[0]["plan"];
}) {
  "use step";

  return collectCourseContentTags(() =>
    attachOutlineChapter({
      plan,
      resolution: {
        id: chapterId,
        kind: "existing",
        match: "exact",
        probability: null,
        verdicts: [],
      },
    }),
  );
}

export async function finishWrittenChapterStep(input: Parameters<typeof finishOutlineChapter>[0]) {
  "use step";
  return collectCourseContentTags(() => finishOutlineChapter(input));
}

export async function finishWrittenCourseStep(input: Parameters<typeof finishWrittenCourse>[0]) {
  "use step";
  return collectCourseContentTags(() => finishWrittenCourse(input));
}

export async function findGoalCourseStep(goalId: string) {
  "use step";
  return findGoalCourse(goalId);
}
