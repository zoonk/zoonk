"use client";

import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";

/**
 * What a company's lesson is called, over the first thing it says: people also land here from a
 * search or a link. The header says it to screen readers.
 */
export function LessonOpening({ stepId }: { stepId: string }) {
  const { lesson } = useLessonPlayerConfig();
  const { state } = useLessonPlayer();

  return (
    state.queue[0] === stepId && (
      <p
        aria-hidden="true"
        className="text-muted-foreground text-base text-pretty"
        data-slot="lesson-opening"
      >
        {lesson.title}
      </p>
    )
  );
}
