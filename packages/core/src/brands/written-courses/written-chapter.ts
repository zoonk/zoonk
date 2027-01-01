import { MAX_ANSWER_LESSONS } from "@zoonk/ai/tasks/brands/brand-answer-rules";
import { type CourseTarget } from "./course-target";

/** Its lessons start from what an applicant or a teammate already does, so there's no level to pick. */
export const WRITTEN_LEVEL = "beginner" as const;

/** Stored in every chapter written for a company, so it never changes. */
const KEY_PREFIX = "brand-answer:";

export function getWrittenChapterKey({ id, kind }: Pick<CourseTarget, "id" | "kind">): string {
  return `${KEY_PREFIX}${kind}:${id}`;
}

/**
 * A plan someone started on a company's page before its lessons played without one has a chapter with
 * exactly the lessons that page promised: none is matched, shared or added.
 */
export const PROMISED_CHAPTER_PREFIX = `${KEY_PREFIX}academy:`;

/**
 * How many lessons planning one may add beside it: a short path never grows past its ten, whatever
 * its lessons' plans ask for, and one whose page promised its lessons never gains any. Null for a
 * chapter with no such end.
 */
export function getLessonRoom({
  chapter: { identityKey },
  lessonCount,
}: {
  chapter: { identityKey: string };
  lessonCount: number;
}): number | null {
  if (identityKey.startsWith(PROMISED_CHAPTER_PREFIX)) {
    return 0;
  }

  return identityKey.includes(KEY_PREFIX) ? Math.max(0, MAX_ANSWER_LESSONS - lessonCount) : null;
}
