"use client";

import { saveBuddyAction } from "@/app/[lang]/(app)/(settings)/settings/appearance/actions";
import { markCertificateShownAction } from "@/components/learn/certificate-actions";
import { markMilestoneShownAction } from "@/components/learn/milestone-actions";
import { useBrowserOrigin } from "@/lib/http/use-browser-origin";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { type StoryHost, StoryHostProvider } from "@zoonk/learn/session/story/story-host";
import { getCertificateLinks, getCertificatePath } from "@zoonk/utils/certificate-links";
import { StoryUpNext } from "./story-up-next";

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
  const origin = useBrowserOrigin();

  const host: StoryHost = {
    certificateLinks: origin ? (facts) => getCertificateLinks({ ...facts, origin }) : null,
    certificatePath: getCertificatePath,
    markCertificateShown: (code) => void markCertificateShownAction(code),
    markMilestoneShown: (milestoneId) => void markMilestoneShownAction(milestoneId),
    renderUpNext: (input) => <StoryUpNext {...input} />,
    soundsEnabled,
    wearGlasses: buddy
      ? (glasses) => saveBuddyAction({ glasses, kind: buddy.kind, name: buddy.name })
      : undefined,
  };

  return <StoryHostProvider host={host}>{children}</StoryHostProvider>;
}
