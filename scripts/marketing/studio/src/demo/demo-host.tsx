"use client";

import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import { PageTitle } from "@zoonk/ui/components/page-top";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode } from "react";

export function DemoHost({
  children,
  fullScreen,
  heading,
  title,
}: {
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
