"use client";

import {
  getLearnerSummaryState,
  subscribeToLearnerSummary,
} from "@zoonk/learner-web/lib/learner/learner-store";
import { hasSessionHint } from "@zoonk/learner-web/lib/learner/session-hint";
import { usePaletteRequest } from "@zoonk/ui/hooks/use-palette-request";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { useEffect, useState, useSyncExternalStore } from "react";

const paletteDialog = createOnDemand(() => import("./app-command-palette-dialog"));

const frameScopes = { count: 0, listeners: new Set<() => void>() };

function changeFrameScopes(change: 1 | -1) {
  frameScopes.count += change;
  frameScopes.listeners.forEach((listener) => listener());
}

export function CommandPaletteScope() {
  useEffect(() => {
    changeFrameScopes(1);
    return () => changeFrameScopes(-1);
  }, []);

  return null;
}

/** Anyone with a session has the palette everywhere; a visitor has it only in the app's frame. */
export function canOpenPalette(): boolean {
  return frameScopes.count > 0 || hasSessionHint() || getLearnerSummaryState().status === "ready";
}

function subscribeToPaletteScope(listener: () => void): () => void {
  frameScopes.listeners.add(listener);
  const stopLearner = subscribeToLearnerSummary(listener);

  return () => {
    frameScopes.listeners.delete(listener);
    stopLearner();
  };
}

export function usePaletteAllowed(): boolean {
  return useSyncExternalStore(subscribeToPaletteScope, canOpenPalette, () => false);
}

export function AppCommandPalette() {
  const [requested, setRequested] = useState(false);
  const allowed = usePaletteAllowed();
  const Dialog = paletteDialog.useModule({ enabled: requested && allowed })?.default;

  usePaletteRequest({
    canOpen: canOpenPalette,
    isMounted: Boolean(Dialog),
    load: paletteDialog.load,
    onRequest: () => setRequested(true),
  });

  return Dialog ? <Dialog /> : null;
}
