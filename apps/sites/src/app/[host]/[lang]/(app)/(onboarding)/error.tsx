"use client";

import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { FramePageError } from "@zoonk/learner-web/components/errors/frame-page-error";

export default function OnboardingError(props: React.ComponentProps<typeof FramePageError>) {
  return (
    <>
      <LearnPageBar back={{ href: "/today" }} root />
      <FramePageError {...props} />
    </>
  );
}
