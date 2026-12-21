"use client";

import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import { TaskClose } from "@zoonk/learn/_components/task-close";
import { TaskHeader, TaskHeaderBar, TaskHeaderSide } from "@zoonk/learn/_components/task-header";
import { PreviewLink as Link } from "@zoonk/player/preview/preview-link";
import { PageTitle } from "@zoonk/ui/components/page-top";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode } from "react";

/**
 * A real screen of the product with example data, as a page of its own; only ✕ leaves it. `back` is the page that
 * shows it, which ✕ returns to, also when a visitor opened the demo directly.
 */
export function DemoHost({
  back,
  backLabel,
  children,
  fullScreen,
  heading,
  title,
}: {
  back: string;
  backLabel: string;
  children: ReactNode;
  /** A screen that brings its own bar, such as a lesson, which also returns with its ✕. */
  fullScreen: boolean;
  /** The page's title for a screen that draws none of its own, such as a lesson's player. */
  heading?: string;
  /** A title the product's page draws over the screen, such as Memory's, shown as it does. */
  title?: string;
}) {
  return (
    <DemoLearnProvider>
      <div className="bg-background flex min-h-dvh flex-col" data-slot="demo">
        {heading && <h1 className="sr-only">{heading}</h1>}
        {/* The task header's own ✕, so it sits where a lesson's or a call's does. */}
        {!fullScreen && (
          <TaskHeader className="bg-background sticky top-0">
            <TaskHeaderBar>
              <TaskHeaderSide align="start">
                <TaskClose href={back} label={backLabel} link={Link} />
              </TaskHeaderSide>
            </TaskHeaderBar>
          </TaskHeader>
        )}

        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col",
            !fullScreen && "max-w-column mx-auto w-full px-4",
          )}
          data-slot="demo-content"
        >
          {title && <PageTitle className="mt-3 mb-6">{title}</PageTitle>}
          {children}
        </div>
      </div>
    </DemoLearnProvider>
  );
}

/** A screen that writes dates relative to today, which a prerender can't know, draws on the device. */
export function OnDevice({ children }: { children: ReactNode }) {
  const mounted = useIsMounted();
  return mounted ? children : null;
}
