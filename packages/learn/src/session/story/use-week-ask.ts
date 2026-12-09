"use client";

import { useReminderAsk } from "../../reminders/reminder-offer";
import { type StoryBeat } from "./story-beats";
import { useStoryHost } from "./story-host";

/**
 * The daily reminder the week's screen asks about, once per learner: `onOpen` claims the ask as that
 * screen opens. A story read back later asks nothing.
 */
export function useWeekAsk({ beats, live }: { beats: readonly StoryBeat[]; live: boolean }) {
  const host = useStoryHost();
  const week = beats.find((beat) => beat.kind === "week");

  const { claimOnce, shown } = useReminderAsk({
    actions: host?.reminder,
    ask: live && week ? week.reminder : null,
  });

  return {
    ask: shown,
    onOpen: (beat: StoryBeat) => {
      if (beat.kind === "week" && beat.reminder) {
        claimOnce();
      }
    },
  };
}
