"use client";

import { PlayerInteractionContext, usePlayerInteractionState } from "../../player-context";

export function ActivityBoard({
  arrives,
  children,
  isLocked,
}: {
  arrives: boolean;
  children: React.ReactNode;
  isLocked: boolean;
}) {
  const interactionState = usePlayerInteractionState();

  return (
    <fieldset
      className="flex min-w-0 flex-col gap-2"
      data-arrives={arrives ? "" : undefined}
      disabled={isLocked}
      inert={isLocked}
    >
      {/* `inert` stops clicks but not the window-level keys a canvas listens to. */}
      <PlayerInteractionContext value={isLocked ? "paused" : interactionState}>
        {children}
      </PlayerInteractionContext>
    </fieldset>
  );
}
