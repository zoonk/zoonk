import "server-only";
import { revalidateTag } from "next/cache";
import { isCourseContentTag } from "./course-content-tags";

/**
 * Expires only the calling app's cache, so course content, which Main keeps for days, is refused.
 * `updateTag` works only in Server Actions, and core writes also run from Route Handlers and
 * workflows; `{ expire: 0 }` expires the tags at once from all of them.
 */
export function revalidateCacheTags(tags: readonly string[]): void {
  const content = tags.find((tag) => isCourseContentTag(tag));

  if (content) {
    throw new Error(
      `${content} is course content: await revalidateCourseContent after the write commits so Main's copy expires too`,
    );
  }

  new Set(tags).forEach((tag) => {
    revalidateTag(tag, { expire: 0 });
  });
}
