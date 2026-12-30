import { getWrittenChapterKey } from "../../written-courses/written-chapter";

/** What the job's lessons go under, one chapter for each language they're written in. */
export function getOpeningChapterKey(openingId: string): string {
  return getWrittenChapterKey({ id: openingId, kind: "opening" });
}
