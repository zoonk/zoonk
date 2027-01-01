import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";

/** A lesson's own drawing, by its file in Main's `lesson-icons`. */
export function toPicture(name: string | undefined): LessonIcon | null {
  return name
    ? { smallUrl: `/lesson-icons/${name}-96.webp`, url: `/lesson-icons/${name}-256.webp` }
    : null;
}
