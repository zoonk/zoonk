"use client";

import { preloadSounds } from "@zoonk/ui/lib/sounds";
import { type BuddyGlasses } from "@zoonk/utils/buddy";
import { type ReactNode, createContext, use, useEffect } from "react";
import { type StoryMoment } from "../session-types";
import { type StoryEnd } from "./story";

/**
 * What a story asks of the app that shows it. Each mark is a write the learner's Continue made, so
 * a screen never drawn stays unseen for the next result.
 */
export type StoryHost = {
  /** Where a certificate opens, for its screen's "View". */
  certificatePath: (code: string) => string;
  markCertificateShown: (code: string) => void;
  markMilestoneShown: (milestoneId: string) => void;
  /**
   * Up next as a story's last screen, drawn from the queue the result carried; `extra` is the one
   * row of offers a task's end has (a level check, a chapter's test).
   */
  renderUpNext?: (input: {
    extra: ReactNode;
    hosted: boolean;
    moment: StoryMoment;
    story: StoryEnd;
  }) => ReactNode;
  /** Whether the learner keeps Sounds on; haptics play either way. */
  soundsEnabled: boolean;
  wearGlasses?: (glasses: BuddyGlasses) => Promise<boolean>;
};

const StoryHostContext = createContext<StoryHost | null>(null);

export function StoryHostProvider({
  children,
  host,
}: {
  children: React.ReactNode;
  host: StoryHost;
}) {
  // Every task this page runs ends on Done, which plays the moment its screen opens.
  useEffect(() => {
    preloadSounds(["done"]);
  }, []);

  return <StoryHostContext value={host}>{children}</StoryHostContext>;
}

/** Null where no host answers: the story still shows, silent, and marks nothing. */
export function useStoryHost(): StoryHost | null {
  return use(StoryHostContext);
}
