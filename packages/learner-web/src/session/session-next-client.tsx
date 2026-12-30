"use client";

import { type CompletionStory } from "@zoonk/core/sessions/completion-story-contract";
import { type GoalNext, type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { GoalStory } from "@zoonk/learn/session/story/session-story";
import { type StoryEnd } from "@zoonk/learn/session/story/story";
import { getShownBeats } from "@zoonk/learn/session/story/story-beats";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { type ComponentProps, useEffect } from "react";
import { GoalUpNext } from "../components/session/goal-up-next";
import { redirect, useRouter } from "../i18n/navigation";
import { type LearnerBuddy } from "../lib/learn/learner-buddy";
import { forgetHandedStory, readHandedStory } from "../lib/session/story-handoff";
import { SESSION_EXIT_HREF } from "./session-exit";

/** The story a tap handed over plays once here; the page it's on keeps it while it stays open. */
function useHandedStory(storyId: string | null): CompletionStory | null {
  const story = useFirstValue(readHandedStory(storyId));

  useEffect(() => {
    if (storyId) {
      forgetHandedStory(storyId);
    }
  }, [storyId]);

  return story;
}

type UpNextProps = Omit<ComponentProps<typeof GoalUpNext>, "goalId" | "next" | "stop" | "story">;

/**
 * Up next for a goal. A story a tap handed over (`storyId`) plays before it, and the story of the
 * finished task the address names (`readback`) is read back, still. Without a next stop the story
 * goes on to Learn.
 */
export function SessionNextClient({
  buddy,
  goalId,
  next,
  readback = null,
  stop,
  storyId,
  ...facts
}: UpNextProps & {
  buddy: LearnerBuddy;
  goalId: string;
  readback?: CompletionStory | null;
  storyId: string | null;
} & ({ next: GoalNext; stop: GoalStop } | { next?: undefined; stop?: undefined })) {
  const router = useRouter();
  const locale = useAppLocale();
  const handed = useHandedStory(storyId);
  const story = handed ?? readback;

  // A story handed over in another tab, or before a reload, isn't here: what's next is Learn.
  if (!story && !next) {
    redirect({ href: SESSION_EXIT_HREF, locale });
  }

  const toLearn = () => {
    router.replace(SESSION_EXIT_HREF);
    return Promise.resolve(true);
  };

  const upNext = next
    ? (end: StoryEnd | null) => (
        <GoalUpNext {...facts} goalId={goalId} next={next} rereads stop={stop} story={end} />
      )
    : undefined;

  if (!story) {
    return upNext?.(null);
  }

  return (
    <GoalStory
      beats={getShownBeats(story.beats)}
      buddy={buddy}
      exitHref={SESSION_EXIT_HREF}
      live={handed !== null}
      onDone={toLearn}
      renderEnd={upNext}
    />
  );
}
