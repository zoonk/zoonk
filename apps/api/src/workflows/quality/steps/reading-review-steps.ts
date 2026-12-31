import {
  type ReadingFix,
  type ReadingReview,
  publishReadingFix,
  reviewReadingLesson,
  writeReadingFix,
} from "@zoonk/core/library/language/reading/review-reading-lesson";

export async function reviewReadingLessonStep(
  input: Parameters<typeof reviewReadingLesson>[0],
): Promise<ReadingReview | null> {
  "use step";

  return reviewReadingLesson(input);
}

export async function writeReadingFixStep(
  input: Parameters<typeof writeReadingFix>[0],
): Promise<ReadingFix> {
  "use step";

  return writeReadingFix(input);
}

export async function publishReadingFixStep(
  input: Parameters<typeof publishReadingFix>[0],
): Promise<number | null> {
  "use step";

  return publishReadingFix(input);
}
