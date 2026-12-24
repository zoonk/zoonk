import { ensureAnswerCourse } from "@zoonk/core/brands/problems/answer-course";
import { findCourseTarget, findGoalAnswer } from "@zoonk/core/brands/problems/find-answer";
import {
  countUnreadDocuments,
  pickAnswerPages,
} from "@zoonk/core/brands/problems/pick-answer-pages";
import { saveAcademyLessons } from "@zoonk/core/brands/problems/save-academy-lessons";
import {
  findCultureTarget,
  listPlacedLessons,
  writeAnswer,
} from "@zoonk/core/brands/problems/write-answer";
import {
  claimAnswer,
  finishAnswerCourse,
  planAnswerChapter,
} from "@zoonk/core/brands/problems/write-answer-course";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";
import {
  attachOutlineChapter,
  finishOutlineChapter,
} from "@zoonk/core/library/curriculum/save-outline-chapter";

export async function ensureAnswerCourseStep(input: Parameters<typeof ensureAnswerCourse>[0]) {
  "use step";
  return ensureAnswerCourse(input);
}

export async function findCourseTargetStep(courseId: string) {
  "use step";
  return findCourseTarget(courseId);
}

export async function countUnreadDocumentsStep(courseId: string) {
  "use step";
  return countUnreadDocuments(courseId);
}

export async function claimAnswerStep(input: Parameters<typeof claimAnswer>[0]) {
  "use step";
  return claimAnswer(input);
}

export async function findCultureTargetStep(input: Parameters<typeof findCultureTarget>[0]) {
  "use step";
  return findCultureTarget(input);
}

export async function listPlacedLessonsStep(input: Parameters<typeof listPlacedLessons>[0]) {
  "use step";
  return listPlacedLessons(input);
}

export async function pickAnswerPagesStep(input: Parameters<typeof pickAnswerPages>[0]) {
  "use step";
  return pickAnswerPages(input);
}

export async function writeAnswerStep(input: Parameters<typeof writeAnswer>[0]) {
  "use step";
  return writeAnswer(input);
}

export async function planAnswerChapterStep(input: Parameters<typeof planAnswerChapter>[0]) {
  "use step";
  return planAnswerChapter(input);
}

export async function saveAcademyLessonsStep(input: Parameters<typeof saveAcademyLessons>[0]) {
  "use step";
  return collectCourseContentTags(() => saveAcademyLessons(input));
}

export async function attachAnswerChapterStep({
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

export async function finishAnswerChapterStep(input: Parameters<typeof finishOutlineChapter>[0]) {
  "use step";
  return collectCourseContentTags(() => finishOutlineChapter(input));
}

export async function finishAnswerCourseStep(input: Parameters<typeof finishAnswerCourse>[0]) {
  "use step";
  return collectCourseContentTags(() => finishAnswerCourse(input));
}

export async function findGoalAnswerStep(goalId: string) {
  "use step";
  return findGoalAnswer(goalId);
}
