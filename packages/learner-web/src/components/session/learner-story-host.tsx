"use client";

import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { type StoryHost, StoryHostProvider } from "@zoonk/learn/session/story/story-host";
import { getCertificatePath } from "@zoonk/utils/certificate-links";
import { useEffect } from "react";
import { getCourseHref } from "../../data/courses/course-href";
import { useReminderAskActions } from "../../lib/reminders/use-reminder-ask-actions";
import { useAcceptNextLevel } from "../../lib/session/use-accept-next-level";
import { certificateTestHref } from "../../lib/skill-test/skill-test-href";
import { wearBuddyGlassesAction } from "../../settings/appearance-actions";
import { markCertificateShownAction } from "../learn/certificate-actions";
import { useLearnerSite } from "../learn/learner-site";
import { markMilestoneShownAction } from "../learn/milestone-actions";
import { LazyStoryUpNext, storyUpNext } from "./lazy-story-up-next";

/** Around every screen that can tell a story: what it marks as seen, links to and plays from. */
export function LearnerStoryHost({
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
  const { company } = useLearnerSite();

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
    skillTestPath: company ? undefined : certificateTestHref,
    soundsEnabled,
    wearGlasses: buddy ? wearBuddyGlassesAction : undefined,
  };

  return <StoryHostProvider host={host}>{children}</StoryHostProvider>;
}
