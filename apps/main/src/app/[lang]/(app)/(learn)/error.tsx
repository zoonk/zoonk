"use client";

import { FramePageError } from "@zoonk/learner-web/components/errors/frame-page-error";
import { FallbackPageBar } from "@zoonk/learner-web/frame/fallback-page-bar";

export default function PageError(props: React.ComponentProps<typeof FramePageError>) {
  return (
    <>
      <FallbackPageBar />
      <FramePageError {...props} />
    </>
  );
}
