"use client";

import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { type ComponentProps, Suspense } from "react";
import { type StoryUpNext } from "./story-up-next";

/** Up next ends a story, so a task's page loads it after it opens. */
export const storyUpNext = createOnDemand(() => import("./story-up-next"));

function LoadedStoryUpNext(props: ComponentProps<typeof StoryUpNext>) {
  const UpNext = storyUpNext.useRequiredModule().StoryUpNext;
  return <UpNext {...props} />;
}

export function LazyStoryUpNext(props: ComponentProps<typeof StoryUpNext>) {
  return (
    <Suspense>
      <LoadedStoryUpNext {...props} />
    </Suspense>
  );
}
