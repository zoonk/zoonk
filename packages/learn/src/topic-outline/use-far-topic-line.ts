"use client";

import { useExtracted } from "next-intl";

/** How many lessons a topic will have, before they're outlined. */
export function useFarTopicLine() {
  const t = useExtracted();

  return function farTopicLine(lessons: number | null): string | null {
    return lessons === null
      ? null
      : t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons });
  };
}

export function useWritingLine() {
  const t = useExtracted();
  const farLine = useFarTopicLine();

  return ({ far, lessons }: { far: boolean; lessons: number | null }) =>
    far
      ? farLine(lessons)
      : t({
          description: "[upcoming-lessons] Status while upcoming lessons are still being prepared.",
          message: "Not ready yet",
        });
}
