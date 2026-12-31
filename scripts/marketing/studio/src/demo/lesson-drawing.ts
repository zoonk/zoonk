import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";

/** One of the library's drawings, by its file in Main's `lesson-icons`. */
export function toDrawing(name: string | undefined): LessonIcon | null {
  return name
    ? { smallUrl: `/lesson-icons/${name}-96.webp`, url: `/lesson-icons/${name}-256.webp` }
    : null;
}
