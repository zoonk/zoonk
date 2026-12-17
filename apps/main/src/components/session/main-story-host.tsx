"use client";

import { wearBuddyGlassesAction } from "@/app/[lang]/(app)/(settings)/settings/appearance/actions";
import { markCertificateShownAction } from "@/components/learn/certificate-actions";
import { markMilestoneShownAction } from "@/components/learn/milestone-actions";
import { getCourseHref } from "@/data/courses/course-href";
import { useReminderAskActions } from "@/lib/reminders/use-reminder-ask-actions";
import { useAcceptNextLevel } from "@/lib/session/use-accept-next-level";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { type StoryHost, StoryHostProvider } from "@zoonk/learn/session/story/story-host";
import { getCertificatePath } from "@zoonk/utils/certificate-links";
import { useEffect } from "react";
import { LazyStoryUpNext, storyUpNext } from "./lazy-story-up-next";

/** Around every screen that can tell a story: what it marks as seen, links to and plays from. */
export function MainStoryHost({
  buddy,
  children,
  soundsEnabled,
}: {
  buddy: LearnBuddy | null;
  children: React.ReactNode;
  soundsEnabled: boolean;
}) {
  const acceptNextLevel = useAcceptNextLevel();
  const reminder = useReminderAskActions();

  useEffect(() => {
    void storyUpNext.load();
  }, []);

  const host: StoryHost = {
    acceptNextLevel,
    certificatePath: getCertificatePath,
    courseHref: getCourseHref,
    markCertificateShown: (code) => void markCertificateShownAction(code),
    markMilestoneShown: (milestoneId) => void markMilestoneShownAction(milestoneId),
    reminder,
    renderUpNext: (input) => <LazyStoryUpNext {...input} />,
    soundsEnabled,
    wearGlasses: buddy ? wearBuddyGlassesAction : undefined,
  };

  return <StoryHostProvider host={host}>{children}</StoryHostProvider>;
}
