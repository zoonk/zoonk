import { MAX_ANSWER_LESSONS } from "@zoonk/ai/tasks/brands/brand-answer-rules";
import { type AnswerTarget } from "./brand-request-contract";

/** Its lessons start from what a customer or an applicant already does, so there's no level to pick. */
export const ANSWER_LEVEL = "beginner" as const;

const KEY_PREFIX = "brand-answer:";

export function getAnswerChapterKey({ id, kind }: AnswerTarget): string {
  return `${KEY_PREFIX}${kind}:${id}`;
}

/** Its lessons are the ones its course's page promises: none is matched, shared or added. */
export const ACADEMY_CHAPTER_PREFIX = `${KEY_PREFIX}academy:`;

function isAnswerChapter({ identityKey }: { identityKey: string }): boolean {
  return identityKey.includes(KEY_PREFIX);
}

/**
 * How many lessons planning one may add beside it: a short path never grows past its ten, whatever
 * its lessons' plans ask for, and a course on a company's page never gains one. Null for a chapter
 * with no such end.
 */
export function getAnswerRoom({
  chapter,
  lessonCount,
}: {
  chapter: { identityKey: string };
  lessonCount: number;
}): number | null {
  if (chapter.identityKey.startsWith(ACADEMY_CHAPTER_PREFIX)) {
    return 0;
  }

  return isAnswerChapter(chapter) ? Math.max(0, MAX_ANSWER_LESSONS - lessonCount) : null;
}
