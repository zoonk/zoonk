"use client";

import { saveBuddyAction } from "@/app/[lang]/(app)/(settings)/settings/appearance/actions";
import { markCertificateShownAction } from "@/components/learn/certificate-actions";
import { markMilestoneShownAction } from "@/components/learn/milestone-actions";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { type StoryHost, StoryHostProvider } from "@zoonk/learn/session/story/story-host";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { getCertificateLinks, getCertificatePath } from "@zoonk/utils/certificate-links";
import { useMemo } from "react";
import { StoryUpNext } from "./story-up-next";

/** Links come from the browser's own origin, so a preview's point at the preview; the server has none. */
function useBrowserOrigin(): string | null {
  return useBrowserValue(
    () => globalThis.location.origin,
    () => null,
  );
}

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

  const host = useMemo(
    (): StoryHost => ({
      certificateLinks: origin ? (facts) => getCertificateLinks({ ...facts, origin }) : null,
      certificatePath: getCertificatePath,
      markCertificateShown: (code) => void markCertificateShownAction(code),
      markMilestoneShown: (milestoneId) => void markMilestoneShownAction(milestoneId),
      renderUpNext: (input) => <StoryUpNext {...input} />,
      soundsEnabled,
      wearGlasses: buddy
        ? (glasses) => saveBuddyAction({ glasses, kind: buddy.kind, name: buddy.name })
        : undefined,
    }),
    [buddy, origin, soundsEnabled],
  );

  return <StoryHostProvider host={host}>{children}</StoryHostProvider>;
}
