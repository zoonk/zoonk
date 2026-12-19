"use client";

import { Suspense, use } from "react";
import { browser } from "react-dom";
import { ActivityCanvasSkeleton, ActivityNoteContext } from "./_components/activity-canvas";
import { ActivityDataNote } from "./_components/activity-data-note";
import { activityRenderers } from "./activity-registry";
import { type AnyActivityRendererProps } from "./activity-renderer";

function InBrowser({ children }: { children: React.ReactNode }) {
  use(browser());
  return children;
}

export function CanvasBoundary({
  children,
  fallback,
  restored,
}: {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  restored?: boolean;
}) {
  if (restored) {
    return children;
  }

  return (
    <Suspense fallback={fallback ?? <ActivityCanvasSkeleton />}>
      <InBrowser>{children}</InBrowser>
    </Suspense>
  );
}

export function BrowserCanvas(props: AnyActivityRendererProps) {
  const { Canvas } = activityRenderers[props.content.template];

  return (
    <ActivityNoteContext value={<ActivityDataNote content={props.content} />}>
      <Canvas {...props} />
    </ActivityNoteContext>
  );
}
