"use client";

import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { useExtracted } from "next-intl";
import { type ComponentProps, Suspense, useEffect } from "react";
import { PendingMoment } from "../pending-moment";
import { type SessionStory } from "./session-story";

const sessionStory = createOnDemand(() => import("./session-story"));

/** A block's story is its end, so the block loads it after its first question is up. */
export function usePreloadSessionStory() {
  useEffect(() => {
    void sessionStory.load();
  }, []);
}

function LoadedSessionStory(props: ComponentProps<typeof SessionStory>) {
  const { SessionStory: Story } = sessionStory.useRequiredModule();
  return <Story {...props} />;
}

export function LateSessionStory(props: ComponentProps<typeof SessionStory>) {
  const t = useExtracted();

  return (
    <Suspense fallback={<PendingMoment action={t("Continue")} />}>
      <LoadedSessionStory {...props} />
    </Suspense>
  );
}
