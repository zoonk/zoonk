import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";

/** A chapter of ours is known by the first of its lessons that has a picture. */
export function findPicture({
  lessons,
}: {
  lessons: readonly { picture: LessonIcon | null }[];
}): LessonIcon | null {
  return lessons.find(({ picture }) => picture !== null)?.picture ?? null;
}
