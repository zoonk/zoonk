"use client";

import { findSetStop } from "@zoonk/learn/session/set-stops";
import { type StoryHost } from "@zoonk/learn/session/story/story-host";
import { GoalUpNext } from "./goal-up-next";

type UpNextInput = Parameters<NonNullable<StoryHost["renderUpNext"]>>[0];

/**
 * Up next as a story's last screen, drawn at once from what the finished task's result says comes
 * next. The story draws it only for a stop with nothing to wait for (`SessionStory`).
 */
export function StoryUpNext({ availability, extra, goalId, hosted, next, story }: UpNextInput) {
  const stop = findSetStop(next, ({ key }) => key === next.nextKey);

  return (
    stop && (
      <GoalUpNext
        availability={availability}
        extra={extra}
        goalId={goalId}
        hosted={hosted}
        next={next}
        stop={stop}
        story={story}
      />
    )
  );
}
