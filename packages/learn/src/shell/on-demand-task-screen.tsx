"use client";

import { type OnDemand } from "@zoonk/ui/lib/on-demand";
import { Suspense } from "react";
import { PendingMeter } from "../_components/pending-readout";
import { TaskFrame } from "./task-frame";

type ScreenProps<T> = {
  exitHref: string;
  headerTitle?: React.ReactNode;
  render: (loaded: T) => React.ReactNode;
};

/**
 * A task's screen whose code loads after its page, such as the result its questions end on. Server
 * rendering and hydration wait for it, so it's drawn with no boundary that could stream or flash a
 * placeholder; only code that failed to load waits in one.
 */
export function createOnDemandTaskScreen<T>(module: OnDemand<T>) {
  function Required({ render }: Pick<ScreenProps<T>, "render">) {
    return render(module.useRequiredModule());
  }

  return function OnDemandTaskScreen({ exitHref, headerTitle, render }: ScreenProps<T>) {
    const loaded = module.useModule();

    if (loaded) {
      return render(loaded);
    }

    return (
      <Suspense
        fallback={
          <TaskFrame exitHref={exitHref} headerTitle={headerTitle}>
            <div aria-busy="true">
              <PendingMeter />
            </div>
          </TaskFrame>
        }
      >
        <Required render={render} />
      </Suspense>
    );
  };
}
