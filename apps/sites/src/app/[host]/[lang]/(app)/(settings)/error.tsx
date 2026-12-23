"use client";

import { FramePageError } from "@zoonk/learner-web/components/errors/frame-page-error";

export default function PageError(props: React.ComponentProps<typeof FramePageError>) {
  return <FramePageError {...props} />;
}
