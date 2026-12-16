"use client";

import { Suspense, use } from "react";
import { browser } from "react-dom";
import { ActivityCanvasSkeleton, ActivityNoteContext } from "./_components/activity-canvas";
import { ActivityDataNote } from "./_components/activity-data-note";
import { activityRenderers } from "./activity-registry";
import { type AnyActivityRendererProps } from "./activity-renderer";

export function CanvasBoundary({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<ActivityCanvasSkeleton />}>{children}</Suspense>;
}

export function BrowserCanvas(props: AnyActivityRendererProps) {
  use(browser());
  const { Canvas } = activityRenderers[props.content.template];

  return (
    <ActivityNoteContext value={<ActivityDataNote content={props.content} />}>
      <Canvas {...props} />
    </ActivityNoteContext>
  );
}
