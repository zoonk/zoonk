"use client";

import { PlayerInteractionContext, usePlayerInteractionState } from "../../player-context";
import { CanvasKeysContext, CanvasQuestionContext } from "../_utils/canvas-question";

export function ActivityBoard({
  arrives,
  children,
  isLocked,
  setCanvasAsks,
  setCanvasHasKeys,
}: {
  arrives: boolean;
  children: React.ReactNode;
  isLocked: boolean;
  setCanvasAsks: (asking: boolean) => void;
  setCanvasHasKeys: (hasKeys: boolean) => void;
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
        <CanvasQuestionContext value={setCanvasAsks}>
          <CanvasKeysContext value={setCanvasHasKeys}>{children}</CanvasKeysContext>
        </CanvasQuestionContext>
      </PlayerInteractionContext>
    </fieldset>
  );
}
