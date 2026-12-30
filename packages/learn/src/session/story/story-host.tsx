"use client";

import { type OwnedCertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { type HeldStart } from "@zoonk/core/sessions/next-hold-contract";
import { type GoalNext } from "@zoonk/core/stops/goal-next-contract";
import { preloadSounds } from "@zoonk/ui/lib/sounds";
import { type BuddyGlasses } from "@zoonk/utils/buddy";
import { type ReactNode, createContext, use, useEffect } from "react";
import { type ReminderAskActions } from "../../reminders/reminder-offer";
import { storyScreens } from "./load-story-screens";
import { type StoryEnd } from "./story";
import { type NextCourse, type NextLevel } from "./story-next-level";

/**
 * What a story asks of the app that shows it. Each mark is a write the learner's Continue made, so
 * a screen never drawn stays unseen for the next result.
 */
export type StoryHost = {
  /** Starts the next level of a finished goal and opens it. False only for a failure to show. */
  acceptNextLevel?: (offer: NextLevel) => Promise<boolean>;
  /** Where a certificate opens, for its screen's "View". */
  certificatePath: (code: string) => string;
  /** A course's public page, for a finished goal with no next level. */
  courseHref?: (course: NextCourse) => string;
  markCertificateShown: (code: string) => void;
  markMilestoneShown: (milestoneId: string) => void;
  /** Without it the week's screen never asks about a daily reminder. */
  reminder?: ReminderAskActions;
  /**
   * Up next as a story's last screen, from what's next in the goal as the result carried it; `extra`
   * is the one row of offers a task's end has (a level check, a chapter's test).
   */
  renderUpNext?: (input: {
    /** The limit holding the next lesson, as the result said. */
    availability: HeldStart | null;
    extra: ReactNode;
    goalId: string;
    hosted: boolean;
    next: GoalNext;
    story: StoryEnd;
  }) => ReactNode;
  /** Whether the learner keeps Sounds on; haptics play either way. */
  soundsEnabled: boolean;
  /** Where the test of a certificate's level is; null when it has none or it's passed. */
  skillTestPath?: (certificate: OwnedCertificateFacts) => string | null;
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
    void storyScreens.load();
  }, []);

  return <StoryHostContext value={host}>{children}</StoryHostContext>;
}

/** Null where no host answers: the story still shows and marks nothing. */
export function useStoryHost(): StoryHost | null {
  return use(StoryHostContext);
}
