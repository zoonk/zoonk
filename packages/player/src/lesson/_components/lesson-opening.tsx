"use client";

import { ChevronRightIcon } from "lucide-react";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";

/**
 * What a company's lesson is called, over the first thing it says: people also land here from a
 * search or a link. The header says it to screen readers, and the list beside it to everyone.
 */
export function LessonOpening({ stepId }: { stepId: string }) {
  const { lesson, slots } = useLessonPlayerConfig();
  const { state } = useLessonPlayer();

  return (
    state.queue[0] === stepId && (
      <p
        className="text-muted-foreground with-aside:group-data-aside/task:hidden text-base text-pretty"
        data-slot="lesson-opening"
      >
        {slots.partOf && (
          <>
            {slots.partOf}
            <ChevronRightIcon
              aria-hidden="true"
              className="text-faint mx-1 inline size-3.5 align-[-0.125em] rtl:-scale-x-100"
            />
          </>
        )}
        {/* Whole on the next line when it doesn't fit beside its course. */}
        <span aria-hidden="true" className="inline-block">
          {lesson.title}
        </span>
      </p>
    )
  );
}

/** Under the first screen where there's no list beside it: the way to all of it, said in words once. */
export function LessonOpeningEnd({ stepId }: { stepId: string }) {
  const { slots } = useLessonPlayerConfig();
  const { state } = useLessonPlayer();

  return (
    state.queue[0] === stepId && (
      <div className="with-aside:group-data-aside/task:hidden flex empty:hidden">
        {slots.asideEnd}
      </div>
    )
  );
}
