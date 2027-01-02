"use client";

import { createOnDemand } from "@zoonk/ui/lib/on-demand";

/** Only a school has lessons that are heard, so the code of their screens and bar comes with one. */
export const heardParts = createOnDemand(async () => {
  const [{ HeardActionBar }, { HeardStepView }] = await Promise.all([
    import("./heard-action-bar"),
    import("./heard-step-view"),
  ]);

  return { HeardActionBar, HeardStepView };
});
